#!/usr/bin/env python3
"""
Graphiti MCP Server - Exposes Graphiti functionality through the Model Context Protocol (MCP)
"""

import argparse
import asyncio
import logging
import os
import sys
from logging.handlers import RotatingFileHandler
from pathlib import Path
from typing import Any, Optional

from dotenv import load_dotenv
from graphiti_core import Graphiti
from graphiti_core.edges import EntityEdge
from graphiti_core.nodes import EpisodeType, EpisodicNode
from graphiti_core.search.search_filters import SearchFilters
from graphiti_core.utils.maintenance.graph_data_operations import clear_data
from mcp.server.fastmcp import FastMCP
from pydantic import BaseModel
from starlette.responses import JSONResponse

from config.schema import GraphitiConfig, ServerConfig
from models.response_types import (
    EpisodeSearchResponse,
    ErrorResponse,
    FactSearchResponse,
    NodeResult,
    NodeSearchResponse,
    SchemaInitResponse,
    StatusResponse,
    SuccessResponse,
)
from services.factories import DatabaseDriverFactory, EmbedderFactory, LLMClientFactory
from services.queue_service import QueueService
from utils.formatting import format_fact_result

# Load .env file from mcp_server directory
mcp_server_dir = Path(__file__).parent.parent
env_file = mcp_server_dir / '.env'
if env_file.exists():
    load_dotenv(env_file)
else:
    # Try current working directory as fallback
    load_dotenv()


# Semaphore limit for concurrent Graphiti operations.
#
# This controls how many episodes can be processed simultaneously. Each episode
# processing involves multiple LLM calls (entity extraction, deduplication, etc.),
# so the actual number of concurrent LLM requests will be higher.
#
# TUNING GUIDELINES:
#
# LLM Provider Rate Limits (requests per minute):
# - OpenAI Tier 1 (free):     3 RPM   -> SEMAPHORE_LIMIT=1-2
# - OpenAI Tier 2:            60 RPM   -> SEMAPHORE_LIMIT=5-8
# - OpenAI Tier 3:           500 RPM   -> SEMAPHORE_LIMIT=10-15
# - OpenAI Tier 4:         5,000 RPM   -> SEMAPHORE_LIMIT=20-50
# - Anthropic (default):     50 RPM   -> SEMAPHORE_LIMIT=5-8
# - Anthropic (high tier): 1,000 RPM   -> SEMAPHORE_LIMIT=15-30
# - Azure OpenAI (varies):  Consult your quota -> adjust accordingly
#
# SYMPTOMS:
# - Too high: 429 rate limit errors, increased costs from parallel processing
# - Too low: Slow throughput, underutilized API quota
#
# MONITORING:
# - Watch logs for rate limit errors (429)
# - Monitor episode processing times
# - Check LLM provider dashboard for actual request rates
#
# DEFAULT: 10 (suitable for OpenAI Tier 3, mid-tier Anthropic)
SEMAPHORE_LIMIT = int(os.getenv('SEMAPHORE_LIMIT', 10))


# Configure structured logging with timestamps
LOG_FORMAT = '%(asctime)s - %(name)s - %(levelname)s - %(message)s'
DATE_FORMAT = '%Y-%m-%d %H:%M:%S'

# Determine log file path (in mcp_server directory)
mcp_server_dir = Path(__file__).parent.parent
LOG_FILE = mcp_server_dir / 'mcp_server.log'
MAX_LOG_LINES = 5000

class LineCountRotatingFileHandler(RotatingFileHandler):
    """File handler that rotates based on line count, not just file size."""
    
    def __init__(self, filename, max_lines=5000, max_bytes=10*1024*1024, backup_count=1, encoding='utf-8'):
        super().__init__(filename, maxBytes=max_bytes, backupCount=backup_count, encoding=encoding)
        self.max_lines = max_lines
        self.line_count_check_interval = 100  # Check every 100 log entries
        self._log_count = 0
    
    def emit(self, record):
        """Emit a log record and check for rotation based on line count."""
        super().emit(record)
        # Force immediate flush to ensure logs are written
        if hasattr(self.stream, 'flush'):
            try:
                self.stream.flush()
            except Exception:
                pass  # Ignore flush errors
        self._log_count += 1
        
        # Check line count periodically
        if self._log_count >= self.line_count_check_interval:
            self._log_count = 0
            self._check_and_rotate_by_lines()
    
    def _check_and_rotate_by_lines(self):
        """Check if log file exceeds max_lines and rotate if needed."""
        if not LOG_FILE.exists():
            return
        
        try:
            with open(LOG_FILE, 'r', encoding='utf-8') as f:
                lines = f.readlines()
            
            if len(lines) > self.max_lines:
                # Keep only the last max_lines
                lines_to_keep = lines[-self.max_lines:]
                with open(LOG_FILE, 'w', encoding='utf-8') as f:
                    f.writelines(lines_to_keep)
                # Log rotation message
                temp_logger = logging.getLogger(__name__)
                temp_logger.info(f'Log file auto-rotated: kept last {self.max_lines} lines (was {len(lines)} lines)')
        except Exception as e:
            # If rotation fails, log to stderr only
            print(f'Warning: Could not rotate log file by line count: {e}', file=sys.stderr)

def setup_logging():
    """Configure logging to write to both file and stderr with rotation."""
    # Remove any existing handlers
    root_logger = logging.getLogger()
    root_logger.handlers.clear()
    
    # Create formatter
    formatter = logging.Formatter(LOG_FORMAT, datefmt=DATE_FORMAT)
    
    # File handler with line-count-based rotation
    file_handler = LineCountRotatingFileHandler(
        LOG_FILE,
        max_lines=MAX_LOG_LINES,
        max_bytes=10 * 1024 * 1024,  # 10MB max file size (fallback)
        backup_count=1,  # Keep one backup
        encoding='utf-8',
    )
    file_handler.setLevel(logging.INFO)
    file_handler.setFormatter(formatter)
    # Ensure immediate flushing
    file_handler.stream.reconfigure(line_buffering=True) if hasattr(file_handler.stream, 'reconfigure') else None
    
    # Console handler (stderr)
    console_handler = logging.StreamHandler(sys.stderr)
    console_handler.setLevel(logging.INFO)
    console_handler.setFormatter(formatter)
    
    # Add handlers to root logger
    root_logger.setLevel(logging.INFO)
    root_logger.addHandler(file_handler)
    root_logger.addHandler(console_handler)
    
    # Rotate log file if it exceeds MAX_LOG_LINES at startup
    rotate_log_file_if_needed()
    
    # Force immediate write test
    test_msg = f'Logging initialized at {__import__("datetime").datetime.now().strftime("%Y-%m-%d %H:%M:%S")}'
    root_logger.info(test_msg)
    # Force flush all handlers
    for handler in root_logger.handlers:
        handler.flush()
    sys.stderr.flush()

def rotate_log_file_if_needed():
    """Truncate log file to keep only the last MAX_LOG_LINES if it exceeds the limit."""
    if not LOG_FILE.exists():
        return
    
    try:
        with open(LOG_FILE, 'r', encoding='utf-8') as f:
            lines = f.readlines()
        
        if len(lines) > MAX_LOG_LINES:
            # Keep only the last MAX_LOG_LINES
            lines_to_keep = lines[-MAX_LOG_LINES:]
            with open(LOG_FILE, 'w', encoding='utf-8') as f:
                f.writelines(lines_to_keep)
            # Log rotation message after logger is set up
            # We'll use a temporary logger for this
            temp_logger = logging.getLogger(__name__)
            temp_logger.info(f'Log file rotated: kept last {MAX_LOG_LINES} lines (was {len(lines)} lines)')
    except Exception as e:
        # If rotation fails, log to stderr only
        print(f'Warning: Could not rotate log file: {e}', file=sys.stderr)

# Setup logging
setup_logging()

# Test that logging is working - this should appear in the log file
test_logger = logging.getLogger(__name__)
test_logger.info('=' * 60)
test_logger.info('MCP Server module loaded - Logging system initialized')
test_logger.info(f'Log file path: {LOG_FILE.absolute()}')
test_logger.info(f'Log file exists: {LOG_FILE.exists()}')
test_logger.info('=' * 60)

# Force flush to ensure logs are written immediately
import sys
sys.stderr.flush()
if LOG_FILE.exists():
    try:
        # Try to write a test line directly to verify file is writable
        with open(LOG_FILE, 'a', encoding='utf-8') as f:
            f.write(f'{__import__("datetime").datetime.now().strftime("%Y-%m-%d %H:%M:%S")} - {__name__} - INFO - Direct file write test - logging system ready\n')
            f.flush()
    except Exception as e:
        test_logger.error(f'Could not write test line to log file: {e}')

# Configure specific loggers
logging.getLogger('uvicorn').setLevel(logging.INFO)
logging.getLogger('uvicorn.access').setLevel(logging.WARNING)  # Reduce access log noise
logging.getLogger('mcp.server.streamable_http_manager').setLevel(
    logging.WARNING
)  # Reduce MCP noise


# Patch uvicorn's logging config to use our format
def configure_uvicorn_logging():
    """Configure uvicorn loggers to match our format after they're created."""
    formatter = logging.Formatter(LOG_FORMAT, datefmt=DATE_FORMAT)
    
    # Get root logger handlers (file and console)
    root_logger = logging.getLogger()
    handlers = root_logger.handlers
    
    for logger_name in ['uvicorn', 'uvicorn.error', 'uvicorn.access']:
        uvicorn_logger = logging.getLogger(logger_name)
        # Remove existing handlers
        uvicorn_logger.handlers.clear()
        # Add the same handlers as root logger (file + console)
        for handler in handlers:
            uvicorn_logger.addHandler(handler)
        uvicorn_logger.propagate = False


logger = logging.getLogger(__name__)

# Create global config instance - will be properly initialized later
config: GraphitiConfig

# MCP server instructions
GRAPHITI_MCP_INSTRUCTIONS = """
Graphiti is a memory service for AI agents built on a knowledge graph. Graphiti performs well
with dynamic data such as user interactions, changing enterprise data, and external information.

Graphiti transforms information into a richly connected knowledge network, allowing you to 
capture relationships between concepts, entities, and information. The system organizes data as episodes 
(content snippets), nodes (entities), and facts (relationships between entities), creating a dynamic, 
queryable memory store that evolves with new information. Graphiti supports multiple data formats, including 
structured JSON data, enabling seamless integration with existing data pipelines and systems.

Facts contain temporal metadata, allowing you to track the time of creation and whether a fact is invalid 
(superseded by new information).

Key capabilities:
1. Add episodes (text, messages, or JSON) to the knowledge graph with the add_memory tool
2. Search for nodes (entities) in the graph using natural language queries with search_nodes
3. Find relevant facts (relationships between entities) with search_facts
4. Retrieve specific entity edges or episodes by UUID
5. Manage the knowledge graph with tools like delete_episode, delete_entity_edge, and clear_graph

The server connects to a database for persistent storage and uses language models for certain operations. 
Each piece of information is organized by group_id, allowing you to maintain separate knowledge domains.

When adding information, provide descriptive names and detailed content to improve search quality. 
When searching, use specific queries and consider filtering by group_id for more relevant results.

For optimal performance, ensure the database is properly configured and accessible, and valid 
API keys are provided for any language model operations.
"""

# MCP server instance
mcp = FastMCP(
    'Graphiti Agent Memory',
    instructions=GRAPHITI_MCP_INSTRUCTIONS,
)

# Global services
graphiti_service: Optional['GraphitiService'] = None
queue_service: QueueService | None = None

# Global client for backward compatibility
graphiti_client: Graphiti | None = None
semaphore: asyncio.Semaphore


class GraphitiService:
    """Graphiti service using the unified configuration system."""

    def __init__(self, config: GraphitiConfig, semaphore_limit: int = 10):
        self.config = config
        self.semaphore_limit = semaphore_limit
        self.semaphore = asyncio.Semaphore(semaphore_limit)
        self.client: Graphiti | None = None
        self.entity_types = None
        self.edge_types = None
        self.edge_type_map = None

    async def initialize(self) -> None:
        """Initialize the Graphiti client with factory-created components."""
        try:
            # Create clients using factories
            llm_client = None
            embedder_client = None

            # Create LLM client based on configured provider
            try:
                llm_client = LLMClientFactory.create(self.config.llm)
            except Exception as e:
                logger.warning(f'Failed to create LLM client: {e}')

            # Create embedder client based on configured provider
            try:
                embedder_client = EmbedderFactory.create(self.config.embedder)
            except Exception as e:
                logger.warning(f'Failed to create embedder client: {e}')

            # Get database configuration
            db_config = DatabaseDriverFactory.create_config(self.config.database)

            # Note: Entity and edge types are NOT loaded from config on startup
            # They will be discovered intelligently when initialize_schema is called with dataset and instruction
            # This allows the schema to be tailored to the specific dataset domain
            self.entity_types = None
            self.edge_types = None
            self.edge_type_map = None

            # Initialize Graphiti client with appropriate driver
            try:
                if self.config.database.provider.lower() == 'falkordb':
                    # For FalkorDB, create a FalkorDriver instance directly
                    from graphiti_core.driver.falkordb_driver import FalkorDriver

                    falkor_driver = FalkorDriver(
                        host=db_config['host'],
                        port=db_config['port'],
                        password=db_config['password'],
                        database=db_config['database'],
                    )

                    self.client = Graphiti(
                        graph_driver=falkor_driver,
                        llm_client=llm_client,
                        embedder=embedder_client,
                        max_coroutines=self.semaphore_limit,
                    )
                else:
                    # For Neo4j (default), use the original approach
                    self.client = Graphiti(
                        uri=db_config['uri'],
                        user=db_config['user'],
                        password=db_config['password'],
                        llm_client=llm_client,
                        embedder=embedder_client,
                        max_coroutines=self.semaphore_limit,
                    )
            except Exception as db_error:
                # Check for connection errors
                error_msg = str(db_error).lower()
                if 'connection refused' in error_msg or 'could not connect' in error_msg:
                    db_provider = self.config.database.provider
                    if db_provider.lower() == 'falkordb':
                        raise RuntimeError(
                            f'\n{"=" * 70}\n'
                            f'Database Connection Error: FalkorDB is not running\n'
                            f'{"=" * 70}\n\n'
                            f'FalkorDB at {db_config["host"]}:{db_config["port"]} is not accessible.\n\n'
                            f'To start FalkorDB:\n'
                            f'  - Using Docker Compose: cd mcp_server && docker compose up\n'
                            f'  - Or run FalkorDB manually: docker run -p 6379:6379 falkordb/falkordb\n\n'
                            f'{"=" * 70}\n'
                        ) from db_error
                    elif db_provider.lower() == 'neo4j':
                        raise RuntimeError(
                            f'\n{"=" * 70}\n'
                            f'Database Connection Error: Neo4j is not running\n'
                            f'{"=" * 70}\n\n'
                            f'Neo4j at {db_config.get("uri", "unknown")} is not accessible.\n\n'
                            f'To start Neo4j:\n'
                            f'  - Using Docker Compose: cd mcp_server && docker compose -f docker/docker-compose-neo4j.yml up\n'
                            f'  - Or install Neo4j Desktop from: https://neo4j.com/download/\n'
                            f'  - Or run Neo4j manually: docker run -p 7474:7474 -p 7687:7687 neo4j:latest\n\n'
                            f'{"=" * 70}\n'
                        ) from db_error
                    else:
                        raise RuntimeError(
                            f'\n{"=" * 70}\n'
                            f'Database Connection Error: {db_provider} is not running\n'
                            f'{"=" * 70}\n\n'
                            f'{db_provider} at {db_config.get("uri", "unknown")} is not accessible.\n\n'
                            f'Please ensure {db_provider} is running and accessible.\n\n'
                            f'{"=" * 70}\n'
                        ) from db_error
                # Re-raise other errors
                raise

            # Note: Schema/indices are NOT built on startup
            # They will be created when initialize_schema is called with dataset and instruction

            logger.info('Successfully initialized Graphiti client')

            # Log configuration details
            if llm_client:
                logger.info(
                    f'Using LLM provider: {self.config.llm.provider} / {self.config.llm.model}'
                )
            else:
                logger.info('No LLM client configured - entity extraction will be limited')

            if embedder_client:
                logger.info(f'Using Embedder provider: {self.config.embedder.provider}')
            else:
                logger.info('No Embedder client configured - search will be limited')

            # Entity and edge types will be discovered when initialize_schema is called
            logger.info('Entity and edge types will be discovered from dataset when initialize_schema is called')
            logger.info('No entity or edge types loaded from config - schema will be dataset-driven')

            logger.info(
                f'Type discovery: {"enabled" if self.config.graphiti.enable_type_discovery else "disabled"}'
            )
            logger.info(f'Using database: {self.config.database.provider}')
            logger.info(f'Using group_id: {self.config.graphiti.group_id}')

        except Exception as e:
            logger.error(f'Failed to initialize Graphiti client: {e}')
            raise

    async def get_client(self) -> Graphiti:
        """Get the Graphiti client, initializing if necessary."""
        if self.client is None:
            await self.initialize()
        if self.client is None:
            raise RuntimeError('Failed to initialize Graphiti client')
        return self.client

    async def is_schema_initialized(self, group_id: str | None = None) -> bool:
        """Check if the schema (indices and constraints) is initialized for the knowledge graph.
        
        This checks if at least one Graphiti index exists in the database, which indicates
        that build_indices_and_constraints() has been called.
        
        Args:
            group_id: Optional group_id to check. If not provided, uses the default group_id.
                     Note: Schema is global, but we check for Graphiti-specific indices.
            
        Returns:
            True if schema appears to be initialized (indices exist), False otherwise.
        """
        if self.client is None:
            return False
        
        try:
            # Check if Graphiti indices exist by querying for index information
            # Different databases have different ways to query indexes
            provider = self.config.database.provider.lower()
            
            if provider == 'neo4j':
                # For Neo4j, use SHOW INDEXES to check for Graphiti indices
                # We look for at least one Entity or Episodic index
                try:
                    query = "SHOW INDEXES WHERE name CONTAINS 'entity' OR name CONTAINS 'episode' OR name CONTAINS 'episodic'"
                    records, _, _ = await self.client.driver.execute_query(
                        query,
                        routing_='r',
                    )
                    # If we get any results, schema is initialized
                    return len(records) > 0
                except Exception:
                    # Fallback: try CALL db.indexes() for older Neo4j versions
                    try:
                        query = "CALL db.indexes() YIELD name WHERE name CONTAINS 'entity' OR name CONTAINS 'episode' OR name CONTAINS 'episodic' RETURN count(name) as count"
                        records, _, _ = await self.client.driver.execute_query(
                            query,
                            routing_='r',
                        )
                        if records and len(records) > 0:
                            count = records[0].get('count', 0)
                            return count > 0
                    except Exception:
                        pass
            elif provider == 'falkordb':
                # For FalkorDB, use CALL db.indexes()
                try:
                    query = "CALL db.indexes()"
                    records, _, _ = await self.client.driver.execute_query(query)
                    # Check if any Graphiti-related indices exist
                    if records and len(records) > 0:
                        # Look for Entity or Episodic indices
                        for record in records:
                            label = record.get('label', '')
                            if label in ['Entity', 'Episodic', 'Community']:
                                return True
                except Exception:
                    pass
            
            # Fallback: Try to query for Entity nodes - if this works, schema likely exists
            # This is less reliable but works as a last resort
            try:
                entity_query = 'MATCH (n:Entity) RETURN count(n) as count LIMIT 1'
                await self.client.driver.execute_query(
                    entity_query,
                    routing_='r',
                )
                # If query succeeds without error, schema is likely initialized
                return True
            except Exception:
                # If query fails, schema is probably not initialized
                return False
                
        except Exception as e:
            logger.warning(f'Error checking schema initialization: {e}')
            # On error, assume not initialized to be safe
            return False

    async def initialize_schema(
        self,
        dataset: list[dict[str, Any]] | None = None,
        instruction: str | None = None,
        group_id: str | None = None,
    ) -> dict[str, Any]:
        """
        Intelligently initialize the graph schema based on dataset and instruction.
        
        This method:
        1. Creates sample episodes from the dataset
        2. Uses Graphiti's type discovery to intelligently discover entity and edge types
        3. Updates the service's entity_types and edge_types
        4. Builds the database indices and constraints
        
        Args:
            dataset: List of sample data items (dicts with 'name' and 'content' keys, or just strings)
            instruction: Optional instruction/description about the dataset domain
            group_id: Optional group_id for the episodes (uses default if not provided)
            
        Returns:
            Dictionary with discovered types and status
        """
        if self.client is None:
            await self.initialize()
        
        effective_group_id = group_id or self.config.graphiti.group_id
        
        # If no dataset provided, just build basic indices
        if not dataset:
            logger.info('No dataset provided, building basic indices and constraints')
            await self.client.build_indices_and_constraints()
            return {
                'status': 'success',
                'message': 'Basic schema initialized (no type discovery performed)',
                'entity_types': [],
                'edge_types': [],
            }
        
        # Create sample episodes from dataset
        from graphiti_core.nodes import EpisodicNode, EpisodeType
        from datetime import datetime, timezone
        
        episodes = []
        now = datetime.now(timezone.utc)
        
        for i, item in enumerate(dataset[:10]):  # Limit to 10 samples for discovery
            if isinstance(item, str):
                episode = EpisodicNode(
                    name=f'Sample Episode {i+1}',
                    group_id=effective_group_id,
                    labels=[],
                    source=EpisodeType.text,
                    content=item,
                    source_description='Sample data for schema discovery',
                    created_at=now,
                    valid_at=now,
                )
            elif isinstance(item, dict):
                name = item.get('name', f'Sample Episode {i+1}')
                content = item.get('content', str(item))
                episode = EpisodicNode(
                    name=name,
                    group_id=effective_group_id,
                    labels=[],
                    source=EpisodeType.text,
                    content=content,
                    source_description=item.get('source_description', 'Sample data for schema discovery'),
                    created_at=now,
                    valid_at=now,
                )
            else:
                continue
            episodes.append(episode)
        
        if not episodes:
            logger.warning('No valid episodes created from dataset')
            await self.client.build_indices_and_constraints()
            return {
                'status': 'success',
                'message': 'Basic schema initialized (no valid episodes for type discovery)',
                'entity_types': [],
                'edge_types': [],
            }
        
        # Use type discovery to intelligently discover types
        discovered_types = None
        if self.client.llm_client:
            try:
                from graphiti_core.utils.type_discovery import discover_types
                
                # Prepare existing types context
                existing_entity_types = None
                existing_edge_types = None
                if self.entity_types:
                    existing_entity_types = [
                        {'name': name, 'description': getattr(model, '__doc__', '') or ''}
                        for name, model in self.entity_types.items()
                    ]
                if self.edge_types:
                    existing_edge_types = [
                        {'name': name, 'description': getattr(model, '__doc__', '') or ''}
                        for name, model in self.edge_types.items()
                    ]
                
                # Add instruction as a context episode if provided
                episodes_for_discovery = episodes.copy()
                if instruction:
                    instruction_episode = EpisodicNode(
                        name='Schema Discovery Context',
                        group_id=effective_group_id,
                        labels=[],
                        source=EpisodeType.text,
                        content=f'Context and domain information: {instruction}',
                        source_description='Instruction for schema discovery',
                        created_at=now,
                        valid_at=now,
                    )
                    episodes_for_discovery.insert(0, instruction_episode)
                
                discovered_types = await discover_types(
                    llm_client=self.client.llm_client,
                    episodes=episodes_for_discovery,
                    existing_entity_types=existing_entity_types,
                    existing_edge_types=existing_edge_types,
                    max_episodes=len(episodes_for_discovery),
                )
                
                logger.info(
                    f'Discovered {len(discovered_types.entity_types)} entity types and '
                    f'{len(discovered_types.edge_types)} edge types'
                )
                
                # Convert discovered types to Pydantic models and set them (replace, don't merge)
                # This ensures only dataset-discovered types are used, not config-based types
                if discovered_types.entity_types:
                    discovered_entity_dict = {}
                    for et in discovered_types.entity_types:
                        entity_model = type(
                            et.name,
                            (BaseModel,),
                            {'__doc__': et.description},
                        )
                        discovered_entity_dict[et.name] = entity_model
                    
                    # Replace existing types with discovered types (don't merge with config types)
                    self.entity_types = discovered_entity_dict
                    logger.info(f'Set {len(discovered_entity_dict)} discovered entity types (replaced any config-based types)')
                
                if discovered_types.edge_types:
                    discovered_edge_dict = {}
                    discovered_edge_map = {}
                    for edge_type in discovered_types.edge_types:
                        edge_model = type(
                            edge_type.name,
                            (BaseModel,),
                            {'__doc__': edge_type.description},
                        )
                        discovered_edge_dict[edge_type.name] = edge_model
                        
                        # Build edge_type_map
                        for source_type in edge_type.source_types:
                            for target_type in edge_type.target_types:
                                signature = (source_type, target_type)
                                if signature not in discovered_edge_map:
                                    discovered_edge_map[signature] = []
                                discovered_edge_map[signature].append(edge_type.name)
                    
                    # Replace existing types with discovered types (don't merge with config types)
                    self.edge_types = discovered_edge_dict
                    self.edge_type_map = discovered_edge_map
                    logger.info(f'Set {len(discovered_edge_dict)} discovered edge types (replaced any config-based types)')
                
            except Exception as e:
                logger.error(f'Error during type discovery: {e}')
                discovered_types = None
        
        # Build indices and constraints
        await self.client.build_indices_and_constraints()
        
        # Prepare response
        entity_type_list = []
        edge_type_list = []
        
        if discovered_types:
            entity_type_list = [
                {
                    'name': et.name,
                    'description': et.description,
                    'examples': et.examples,
                }
                for et in discovered_types.entity_types
            ]
            edge_type_list = [
                {
                    'name': et.name,
                    'description': et.description,
                    'source_types': et.source_types,
                    'target_types': et.target_types,
                    'examples': et.examples,
                }
                for et in discovered_types.edge_types
            ]
        
        message = f'Schema initialized successfully'
        if discovered_types:
            message += f' with {len(entity_type_list)} entity types and {len(edge_type_list)} edge types discovered'
        else:
            message += ' (basic indices only - type discovery not performed)'
        
        return {
            'status': 'success',
            'message': message,
            'entity_types': entity_type_list,
            'edge_types': edge_type_list,
        }


@mcp.tool()
async def add_memory(
    name: str,
    episode_body: str,
    group_id: str | None = None,
    source: str = 'text',
    source_description: str = '',
    uuid: str | None = None,
) -> SuccessResponse | ErrorResponse:
    """Add an episode to memory. This is the primary way to add information to the graph.

    IMPORTANT: Before calling add_memory, you MUST first initialize the knowledge graph schema
    by calling initialize_schema(). This sets up the necessary database indices and constraints.
    
    If you try to add_memory without initializing the schema first, you will receive an error
    message guiding you to call initialize_schema().

    This function returns immediately and processes the episode addition in the background.
    Episodes for the same group_id are processed sequentially to avoid race conditions.

    Args:
        name (str): Name of the episode
        episode_body (str): The content of the episode to persist to memory. When source='json', this must be a
                           properly escaped JSON string, not a raw Python dictionary. The JSON data will be
                           automatically processed to extract entities and relationships.
        group_id (str, optional): A unique ID for this graph. If not provided, uses the default group_id from CLI
                                 or a generated one.
        source (str, optional): Source type, must be one of:
                               - 'text': For plain text content (default)
                               - 'json': For structured data
                               - 'message': For conversation-style content
        source_description (str, optional): Description of the source
        uuid (str, optional): Optional UUID for the episode

    Examples:
        # Step 1: Initialize the schema first (required)
        initialize_schema(dataset=None, instruction=None, group_id="my_graph")
        
        # Step 2: Then add episodes
        add_memory(
            name="Company News",
            episode_body="Acme Corp announced a new product line today.",
            source="text",
            source_description="news article",
            group_id="my_graph"
        )

        # Adding structured JSON data
        # NOTE: episode_body should be a JSON string (standard JSON escaping)
        add_memory(
            name="Customer Profile",
            episode_body='{"company": {"name": "Acme Technologies"}, "products": [{"id": "P001", "name": "CloudSync"}, {"id": "P002", "name": "DataMiner"}]}',
            source="json",
            source_description="CRM data",
            group_id="my_graph"
        )
    """
    global graphiti_service, queue_service

    logger.info(f'TOOL CALL: add_memory(name="{name[:50]}...", group_id={group_id}, source={source}, source_description="{source_description[:50] if source_description else ""}...", uuid={uuid})')

    if graphiti_service is None or queue_service is None:
        logger.error('TOOL CALL ERROR: add_memory - Services not initialized')
        return ErrorResponse(error='Services not initialized')

    try:
        # Use the provided group_id or fall back to the default from config
        effective_group_id = group_id or config.graphiti.group_id
        logger.info(f'TOOL CALL: add_memory using effective_group_id={effective_group_id}, episode_body length={len(episode_body)}')

        # Try to parse the source as an EpisodeType enum, with fallback to text
        episode_type = EpisodeType.text  # Default
        if source:
            try:
                episode_type = EpisodeType[source.lower()]
            except (KeyError, AttributeError):
                # If the source doesn't match any enum value, use text as default
                logger.warning(f"Unknown source type '{source}', using 'text' as default")
                episode_type = EpisodeType.text

        # Check if schema is initialized before adding episodes
        client = await graphiti_service.get_client()
        schema_initialized = await graphiti_service.is_schema_initialized(effective_group_id)
        
        if not schema_initialized:
            error_msg = (
                f"Knowledge graph schema not initialized for group_id '{effective_group_id}'. "
                f"Please call initialize_schema() first to set up the knowledge graph before adding episodes. "
                f"Example: initialize_schema(dataset=None, instruction=None, group_id='{effective_group_id}')"
            )
            logger.error(f'TOOL CALL ERROR: add_memory - {error_msg}')
            return ErrorResponse(error=error_msg)

        # Submit to queue service for async processing
        await queue_service.add_episode(
            group_id=effective_group_id,
            name=name,
            content=episode_body,
            source_description=source_description,
            episode_type=episode_type,
            entity_types=graphiti_service.entity_types,
            edge_types=graphiti_service.edge_types,
            edge_type_map=graphiti_service.edge_type_map,
            uuid=uuid or None,  # Ensure None is passed if uuid is None
        )

        result_msg = f"Episode '{name}' queued for processing in group '{effective_group_id}'"
        logger.info(f'TOOL CALL SUCCESS: add_memory - {result_msg}')
        return SuccessResponse(message=result_msg)
    except Exception as e:
        error_msg = str(e)
        logger.error(f'TOOL CALL ERROR: add_memory - Error queuing episode: {error_msg}')
        return ErrorResponse(error=f'Error queuing episode: {error_msg}')


@mcp.tool()
async def search_nodes(
    query: str,
    group_ids: list[str] | None = None,
    max_nodes: int = 10,
    entity_types: list[str] | None = None,
) -> NodeSearchResponse | ErrorResponse:
    """Search for nodes in the graph memory.

    Args:
        query: The search query
        group_ids: Optional list of group IDs to filter results
        max_nodes: Maximum number of nodes to return (default: 10)
        entity_types: Optional list of entity type names to filter by
    """
    global graphiti_service

    # Log tool call - ensure it's written immediately
    log_msg = f'TOOL CALL: search_nodes(query="{query}", group_ids={group_ids}, max_nodes={max_nodes}, entity_types={entity_types})'
    logger.info(log_msg)
    # Force flush to ensure log is written
    for handler in logging.getLogger().handlers:
        if hasattr(handler, 'flush'):
            try:
                handler.flush()
            except Exception:
                pass

    if graphiti_service is None:
        logger.error('TOOL CALL ERROR: search_nodes - Graphiti service not initialized')
        return ErrorResponse(error='Graphiti service not initialized')

    try:
        client = await graphiti_service.get_client()

        # Use the provided group_ids or fall back to the default from config if none provided
        effective_group_ids = (
            group_ids
            if group_ids is not None and len(group_ids) > 0
            else [config.graphiti.group_id]
            if config.graphiti.group_id
            else []
        )

        # If we still have an empty list, that means no group_id was provided and config doesn't have one
        # In this case, we should search all groups (pass None to search function)
        # But log a warning since this is unusual
        if not effective_group_ids:
            logger.warning(f'TOOL CALL WARNING: search_nodes - No group_ids provided and no default group_id in config. Searching all groups.')
            effective_group_ids = None

        logger.info(f'TOOL CALL: search_nodes executing with query="{query}", effective_group_ids={effective_group_ids}, max_nodes={max_nodes}, entity_types={entity_types}')
        
        # Debug: Check if any nodes exist in the specified group_ids
        if effective_group_ids:
            try:
                # Count nodes in the group_ids using the driver's execute_query method
                if len(effective_group_ids) == 1:
                    count_query = 'MATCH (n:Entity) WHERE n.group_id = $group_id RETURN count(n) as count'
                    records, _, _ = await client.driver.execute_query(
                        count_query,
                        group_id=effective_group_ids[0],
                        routing_='r',
                    )
                else:
                    count_query = 'MATCH (n:Entity) WHERE n.group_id IN $group_ids RETURN count(n) as count'
                    records, _, _ = await client.driver.execute_query(
                        count_query,
                        group_ids=effective_group_ids,
                        routing_='r',
                    )
                node_count = records[0]['count'] if records and len(records) > 0 else 0
                logger.info(f'Found {node_count} total Entity nodes in group_ids={effective_group_ids}')
            except Exception as e:
                logger.warning(f'Could not count nodes in group_ids={effective_group_ids}: {e}')

        # Create search filters
        search_filters = SearchFilters(
            node_labels=entity_types,
        )

        # Use the search_ method with node search config
        from graphiti_core.search.search_config_recipes import NODE_HYBRID_SEARCH_RRF

        results = await client.search_(
            query=query,
            config=NODE_HYBRID_SEARCH_RRF,
            group_ids=effective_group_ids,
            search_filter=search_filters,
        )

        node_count = len(results.nodes) if results.nodes else 0
        logger.info(f'TOOL CALL: search_nodes returned {node_count} nodes for query="{query}" with group_ids={effective_group_ids}')

        # Extract nodes from results
        nodes = results.nodes[:max_nodes] if results.nodes else []

        if not nodes:
            logger.warning(f'TOOL CALL WARNING: search_nodes - No nodes found for query="{query}" with group_ids={effective_group_ids}. Total nodes in results: {node_count}')
            return NodeSearchResponse(message='No relevant nodes found', nodes=[])

        # Format the results
        node_results = []
        for node in nodes:
            # Get attributes and ensure no embeddings are included
            attrs = node.attributes if hasattr(node, 'attributes') else {}
            # Remove any embedding keys that might be in attributes
            attrs = {k: v for k, v in attrs.items() if 'embedding' not in k.lower()}

            node_results.append(
                NodeResult(
                    uuid=node.uuid,
                    name=node.name,
                    labels=node.labels if node.labels else [],
                    created_at=node.created_at.isoformat() if node.created_at else None,
                    summary=node.summary,
                    group_id=node.group_id,
                    attributes=attrs,
                )
            )

        logger.info(f'TOOL CALL SUCCESS: search_nodes - Returning {len(node_results)} formatted nodes')
        return NodeSearchResponse(message='Nodes retrieved successfully', nodes=node_results)
    except Exception as e:
        error_msg = str(e)
        logger.error(f'TOOL CALL ERROR: search_nodes - Error searching nodes: {error_msg}')
        return ErrorResponse(error=f'Error searching nodes: {error_msg}')


@mcp.tool()
async def search_memory_facts(
    query: str,
    group_ids: list[str] | None = None,
    max_facts: int = 10,
    center_node_uuid: str | None = None,
) -> FactSearchResponse | ErrorResponse:
    """Search the graph memory for relevant facts.

    Args:
        query: The search query
        group_ids: Optional list of group IDs to filter results
        max_facts: Maximum number of facts to return (default: 10)
        center_node_uuid: Optional UUID of a node to center the search around
    """
    global graphiti_service

    # Log tool call - ensure it's written immediately
    log_msg = f'TOOL CALL: search_memory_facts(query="{query}", group_ids={group_ids}, max_facts={max_facts}, center_node_uuid={center_node_uuid})'
    logger.info(log_msg)
    # Force flush to ensure log is written
    for handler in logging.getLogger().handlers:
        if hasattr(handler, 'flush'):
            try:
                handler.flush()
            except Exception:
                pass

    if graphiti_service is None:
        logger.error('TOOL CALL ERROR: search_memory_facts - Graphiti service not initialized')
        return ErrorResponse(error='Graphiti service not initialized')

    try:
        # Validate max_facts parameter
        if max_facts <= 0:
            logger.error(f'TOOL CALL ERROR: search_memory_facts - max_facts must be a positive integer, got {max_facts}')
            return ErrorResponse(error='max_facts must be a positive integer')

        client = await graphiti_service.get_client()

        # Use the provided group_ids or fall back to the default from config if none provided
        effective_group_ids = (
            group_ids
            if group_ids is not None and len(group_ids) > 0
            else [config.graphiti.group_id]
            if config.graphiti.group_id
            else []
        )

        # If we still have an empty list, that means no group_id was provided and config doesn't have one
        if not effective_group_ids:
            logger.warning(f'TOOL CALL WARNING: search_memory_facts - No group_ids provided and no default group_id in config. Searching all groups.')
            effective_group_ids = None

        logger.info(f'TOOL CALL: search_memory_facts executing with query="{query}", effective_group_ids={effective_group_ids}, max_facts={max_facts}, center_node_uuid={center_node_uuid}')

        relevant_edges = await client.search(
            group_ids=effective_group_ids,
            query=query,
            num_results=max_facts,
            center_node_uuid=center_node_uuid,
        )

        edge_count = len(relevant_edges) if relevant_edges else 0
        logger.info(f'TOOL CALL: search_memory_facts returned {edge_count} edges for query="{query}" with group_ids={effective_group_ids}')

        if not relevant_edges:
            logger.warning(f'TOOL CALL WARNING: search_memory_facts - No facts found for query="{query}" with group_ids={effective_group_ids}')
            return FactSearchResponse(message='No relevant facts found', facts=[])

        facts = [format_fact_result(edge) for edge in relevant_edges]
        logger.info(f'TOOL CALL SUCCESS: search_memory_facts - Returning {len(facts)} formatted facts')
        return FactSearchResponse(message='Facts retrieved successfully', facts=facts)
    except Exception as e:
        error_msg = str(e)
        logger.error(f'TOOL CALL ERROR: search_memory_facts - Error searching facts: {error_msg}')
        return ErrorResponse(error=f'Error searching facts: {error_msg}')


@mcp.tool()
async def delete_entity_edge(uuid: str) -> SuccessResponse | ErrorResponse:
    """Delete an entity edge from the graph memory.

    Args:
        uuid: UUID of the entity edge to delete
    """
    global graphiti_service

    if graphiti_service is None:
        return ErrorResponse(error='Graphiti service not initialized')

    try:
        client = await graphiti_service.get_client()

        # Get the entity edge by UUID
        entity_edge = await EntityEdge.get_by_uuid(client.driver, uuid)
        # Delete the edge using its delete method
        await entity_edge.delete(client.driver)
        return SuccessResponse(message=f'Entity edge with UUID {uuid} deleted successfully')
    except Exception as e:
        error_msg = str(e)
        logger.error(f'Error deleting entity edge: {error_msg}')
        return ErrorResponse(error=f'Error deleting entity edge: {error_msg}')


@mcp.tool()
async def delete_episode(uuid: str) -> SuccessResponse | ErrorResponse:
    """Delete an episode from the graph memory.

    Args:
        uuid: UUID of the episode to delete
    """
    global graphiti_service

    if graphiti_service is None:
        return ErrorResponse(error='Graphiti service not initialized')

    try:
        client = await graphiti_service.get_client()

        # Get the episodic node by UUID
        episodic_node = await EpisodicNode.get_by_uuid(client.driver, uuid)
        # Delete the node using its delete method
        await episodic_node.delete(client.driver)
        return SuccessResponse(message=f'Episode with UUID {uuid} deleted successfully')
    except Exception as e:
        error_msg = str(e)
        logger.error(f'Error deleting episode: {error_msg}')
        return ErrorResponse(error=f'Error deleting episode: {error_msg}')


@mcp.tool()
async def get_entity_edge(uuid: str) -> dict[str, Any] | ErrorResponse:
    """Get an entity edge from the graph memory by its UUID.

    Args:
        uuid: UUID of the entity edge to retrieve
    """
    global graphiti_service

    if graphiti_service is None:
        return ErrorResponse(error='Graphiti service not initialized')

    try:
        client = await graphiti_service.get_client()

        # Get the entity edge directly using the EntityEdge class method
        entity_edge = await EntityEdge.get_by_uuid(client.driver, uuid)

        # Use the format_fact_result function to serialize the edge
        # Return the Python dict directly - MCP will handle serialization
        return format_fact_result(entity_edge)
    except Exception as e:
        error_msg = str(e)
        logger.error(f'Error getting entity edge: {error_msg}')
        return ErrorResponse(error=f'Error getting entity edge: {error_msg}')


@mcp.tool()
async def get_episodes(
    group_ids: list[str] | None = None,
    max_episodes: int = 10,
) -> EpisodeSearchResponse | ErrorResponse:
    """Get episodes from the graph memory.

    Args:
        group_ids: Optional list of group IDs to filter results
        max_episodes: Maximum number of episodes to return (default: 10)
    """
    global graphiti_service

    # Log tool call - ensure it's written immediately
    log_msg = f'TOOL CALL: get_episodes(group_ids={group_ids}, max_episodes={max_episodes})'
    logger.info(log_msg)
    # Force flush to ensure log is written
    for handler in logging.getLogger().handlers:
        if hasattr(handler, 'flush'):
            try:
                handler.flush()
            except Exception:
                pass

    if graphiti_service is None:
        logger.error('TOOL CALL ERROR: get_episodes - Graphiti service not initialized')
        return ErrorResponse(error='Graphiti service not initialized')

    try:
        client = await graphiti_service.get_client()

        # Use the provided group_ids or fall back to the default from config if none provided
        effective_group_ids = (
            group_ids
            if group_ids is not None and len(group_ids) > 0
            else [config.graphiti.group_id]
            if config.graphiti.group_id
            else []
        )

        # If we still have an empty list, that means no group_id was provided and config doesn't have one
        if not effective_group_ids:
            logger.warning(f'TOOL CALL WARNING: get_episodes - No group_ids provided and no default group_id in config. Cannot retrieve episodes without group_id.')
            return EpisodeSearchResponse(message='No group_ids specified', episodes=[])

        logger.info(f'TOOL CALL: get_episodes executing with effective_group_ids={effective_group_ids}, max_episodes={max_episodes}')

        # Get episodes from the driver directly
        from graphiti_core.nodes import EpisodicNode

        if effective_group_ids:
            episodes = await EpisodicNode.get_by_group_ids(
                client.driver, effective_group_ids, limit=max_episodes
            )
        else:
            # If no group IDs, we need to use a different approach
            # For now, return empty list when no group IDs specified
            episodes = []

        episode_count = len(episodes) if episodes else 0
        logger.info(f'TOOL CALL: get_episodes returned {episode_count} episodes for group_ids={effective_group_ids}')

        if not episodes:
            logger.warning(f'TOOL CALL WARNING: get_episodes - No episodes found for group_ids={effective_group_ids}')
            return EpisodeSearchResponse(message='No episodes found', episodes=[])

        # Format the results
        episode_results = []
        for episode in episodes:
            episode_dict = {
                'uuid': episode.uuid,
                'name': episode.name,
                'content': episode.content,
                'created_at': episode.created_at.isoformat() if episode.created_at else None,
                'source': episode.source.value
                if hasattr(episode.source, 'value')
                else str(episode.source),
                'source_description': episode.source_description,
                'group_id': episode.group_id,
            }
            episode_results.append(episode_dict)

        logger.info(f'TOOL CALL SUCCESS: get_episodes - Returning {len(episode_results)} formatted episodes')
        return EpisodeSearchResponse(
            message='Episodes retrieved successfully', episodes=episode_results
        )
    except Exception as e:
        error_msg = str(e)
        logger.error(f'TOOL CALL ERROR: get_episodes - Error getting episodes: {error_msg}')
        return ErrorResponse(error=f'Error getting episodes: {error_msg}')


@mcp.tool()
async def clear_graph(group_ids: list[str] | None = None) -> SuccessResponse | ErrorResponse:
    """Clear all data from the graph for specified group IDs.

    Args:
        group_ids: Optional list of group IDs to clear. If not provided, clears the default group.
    """
    global graphiti_service

    if graphiti_service is None:
        return ErrorResponse(error='Graphiti service not initialized')

    try:
        client = await graphiti_service.get_client()

        # Use the provided group_ids or fall back to the default from config if none provided
        effective_group_ids = (
            group_ids or [config.graphiti.group_id] if config.graphiti.group_id else []
        )

        if not effective_group_ids:
            return ErrorResponse(error='No group IDs specified for clearing')

        # Clear data for the specified group IDs
        await clear_data(client.driver, group_ids=effective_group_ids)

        return SuccessResponse(
            message=f'Graph data cleared successfully for group IDs: {", ".join(effective_group_ids)}'
        )
    except Exception as e:
        error_msg = str(e)
        logger.error(f'Error clearing graph: {error_msg}')
        return ErrorResponse(error=f'Error clearing graph: {error_msg}')


@mcp.tool()
async def get_status() -> StatusResponse:
    """Get the status of the Graphiti MCP server and database connection."""
    global graphiti_service

    if graphiti_service is None:
        return StatusResponse(status='error', message='Graphiti service not initialized')

    try:
        client = await graphiti_service.get_client()

        # Test database connection with a simple query
        async with client.driver.session() as session:
            result = await session.run('MATCH (n) RETURN count(n) as count')
            # Consume the result to verify query execution
            if result:
                _ = [record async for record in result]

        # Use the provider from the service's config, not the global
        provider_name = graphiti_service.config.database.provider
        return StatusResponse(
            status='ok',
            message=f'Graphiti MCP server is running and connected to {provider_name} database',
        )
    except Exception as e:
        error_msg = str(e)
        logger.error(f'Error checking database connection: {error_msg}')
        return StatusResponse(
            status='error',
            message=f'Graphiti MCP server is running but database connection failed: {error_msg}',
        )


@mcp.tool()
async def initialize_schema(
    dataset: list[dict[str, Any]] | None = None,
    instruction: str | None = None,
    group_id: str | None = None,
) -> SchemaInitResponse | ErrorResponse:
    """Initialize the graph schema intelligently based on a dataset and instruction.
    
    This tool analyzes the provided dataset and instruction to intelligently discover
    appropriate entity types and relationship types for the knowledge graph. It then
    creates the necessary database indices and constraints.
    
    This should be called BEFORE adding episodes to the graph when you want to use
    custom entity and edge types that are specific to your domain.
    
    Args:
        dataset: List of sample data items. Each item can be:
                - A string (treated as episode content)
                - A dict with 'name' and 'content' keys (and optional 'source_description')
                Example: [
                    {"name": "Sample 1", "content": "John works at Acme Corp"},
                    {"name": "Sample 2", "content": "Acme Corp is located in New York"}
                ]
                Or: ["John works at Acme Corp", "Acme Corp is located in New York"]
        instruction: Optional instruction/description about the dataset domain.
                     This helps guide the type discovery process.
                     Example: "This dataset contains information about companies, employees, and locations"
        group_id: Optional group ID for the schema initialization. If not provided, uses the default group_id.
    
    Returns:
        SuccessResponse with details about discovered types, or ErrorResponse on failure.
    
    Example:
        initialize_schema(
            dataset=[
                {"name": "Sample 1", "content": "John works at Acme Corp"},
                {"name": "Sample 2", "content": "Acme Corp is located in New York"}
            ],
            instruction="This dataset contains information about companies, employees, and locations",
            group_id="my_graph"
        )
    """
    global graphiti_service
    
    logger.info(f'TOOL CALL: initialize_schema(dataset_size={len(dataset) if dataset else 0}, instruction="{instruction[:50] if instruction else None}...", group_id={group_id})')
    
    if graphiti_service is None:
        logger.error('TOOL CALL ERROR: initialize_schema - Graphiti service not initialized')
        return ErrorResponse(error='Graphiti service not initialized')
    
    try:
        result = await graphiti_service.initialize_schema(
            dataset=dataset,
            instruction=instruction,
            group_id=group_id,
        )
        
        if result['status'] == 'success':
            entity_count = len(result.get('entity_types', []))
            edge_count = len(result.get('edge_types', []))
            logger.info(f'TOOL CALL SUCCESS: initialize_schema - {result["message"]}')
            return SchemaInitResponse(
                message=result['message'],
                entity_types=result.get('entity_types', []),
                edge_types=result.get('edge_types', []),
                entity_type_count=entity_count,
                edge_type_count=edge_count,
            )
        else:
            logger.error(f'TOOL CALL ERROR: initialize_schema - {result.get("message", "Unknown error")}')
            return ErrorResponse(error=result.get('message', 'Unknown error during schema initialization'))
    except Exception as e:
        error_msg = str(e)
        logger.error(f'TOOL CALL ERROR: initialize_schema - Error: {error_msg}')
        return ErrorResponse(error=f'Error initializing schema: {error_msg}')


@mcp.tool()
async def build_communities(
    group_ids: list[str] | None = None,
) -> SuccessResponse | ErrorResponse:
    """Build communities of related entities using the Leiden clustering algorithm.
    
    Communities group strongly connected entity nodes together and generate summaries
    that synthesize the information across member entities. This provides high-level
    context about what the graph contains.
    
    IMPORTANT: This operation removes any existing communities before creating new ones.
    It's recommended to call this after adding a significant batch of episodes, or
    periodically to ensure optimal grouping.
    
    Args:
        group_ids: Optional list of group IDs to scope community building.
                   If not provided, communities will be built for the entire graph.
    
    Returns:
        SuccessResponse with the number of communities created, or ErrorResponse on failure.
    
    Example:
        # Build communities for a specific group
        build_communities(group_ids=["my_graph"])
        
        # Build communities for the entire graph
        build_communities()
    """
    global graphiti_service
    
    log_msg = f'TOOL CALL: build_communities(group_ids={group_ids})'
    logger.info(log_msg)
    
    if graphiti_service is None:
        logger.error('TOOL CALL ERROR: build_communities - Graphiti service not initialized')
        return ErrorResponse(error='Graphiti service not initialized')
    
    try:
        client = await graphiti_service.get_client()
        
        # Use the provided group_ids or fall back to the default from config if none provided
        effective_group_ids = (
            group_ids
            if group_ids is not None and len(group_ids) > 0
            else [config.graphiti.group_id]
            if config.graphiti.group_id
            else None
        )
        
        logger.info(f'TOOL CALL: build_communities executing with effective_group_ids={effective_group_ids}')
        
        # Call the build_communities method on the Graphiti client
        community_nodes, community_edges = await client.build_communities(
            group_ids=effective_group_ids
        )
        
        community_count = len(community_nodes) if community_nodes else 0
        edge_count = len(community_edges) if community_edges else 0
        
        logger.info(f'TOOL CALL SUCCESS: build_communities - Created {community_count} communities with {edge_count} member edges')
        
        # Return summary of communities created
        community_summaries = []
        for node in (community_nodes or [])[:10]:  # Limit to first 10 for response
            community_summaries.append({
                'uuid': node.uuid,
                'name': node.name,
                'summary': node.summary[:200] if node.summary else '',
                'group_id': node.group_id,
            })
        
        return SuccessResponse(
            message=f'Successfully built {community_count} communities with {edge_count} member relationships. '
                    f'Communities group related entities and provide high-level summaries.',
        )
    except Exception as e:
        error_msg = str(e)
        logger.error(f'TOOL CALL ERROR: build_communities - Error: {error_msg}')
        return ErrorResponse(error=f'Error building communities: {error_msg}')


@mcp.custom_route('/health', methods=['GET'])
async def health_check(request) -> JSONResponse:
    """Health check endpoint for Docker and load balancers."""
    return JSONResponse({'status': 'healthy', 'service': 'graphiti-mcp'})


async def initialize_server() -> ServerConfig:
    """Parse CLI arguments and initialize the Graphiti server configuration."""
    global config, graphiti_service, queue_service, graphiti_client, semaphore

    parser = argparse.ArgumentParser(
        description='Run the Graphiti MCP server with YAML configuration support'
    )

    # Configuration file argument
    # Default to config/config.yaml relative to the mcp_server directory
    default_config = Path(__file__).parent.parent / 'config' / 'config.yaml'
    parser.add_argument(
        '--config',
        type=Path,
        default=default_config,
        help='Path to YAML configuration file (default: config/config.yaml)',
    )

    # Transport arguments
    parser.add_argument(
        '--transport',
        choices=['sse', 'stdio', 'http'],
        help='Transport to use: http (recommended, default), stdio (standard I/O), or sse (deprecated)',
    )
    parser.add_argument(
        '--host',
        help='Host to bind the MCP server to',
    )
    parser.add_argument(
        '--port',
        type=int,
        help='Port to bind the MCP server to',
    )

    # Provider selection arguments
    parser.add_argument(
        '--llm-provider',
        choices=['openai', 'azure_openai', 'anthropic', 'gemini', 'groq'],
        help='LLM provider to use',
    )
    parser.add_argument(
        '--embedder-provider',
        choices=['openai', 'azure_openai', 'gemini', 'voyage'],
        help='Embedder provider to use',
    )
    parser.add_argument(
        '--database-provider',
        choices=['neo4j', 'falkordb'],
        help='Database provider to use',
    )

    # LLM configuration arguments
    parser.add_argument('--model', help='Model name to use with the LLM client')
    parser.add_argument('--small-model', help='Small model name to use with the LLM client')
    parser.add_argument(
        '--temperature', type=float, help='Temperature setting for the LLM (0.0-2.0)'
    )

    # Embedder configuration arguments
    parser.add_argument('--embedder-model', help='Model name to use with the embedder')

    # Graphiti-specific arguments
    parser.add_argument(
        '--group-id',
        help='Namespace for the graph. If not provided, uses config file or generates random UUID.',
    )
    parser.add_argument(
        '--user-id',
        help='User ID for tracking operations',
    )
    parser.add_argument(
        '--destroy-graph',
        action='store_true',
        help='Destroy all Graphiti graphs on startup',
    )

    args = parser.parse_args()

    # Set config path in environment for the settings to pick up
    if args.config:
        os.environ['CONFIG_PATH'] = str(args.config)

    # Load configuration with environment variables and YAML
    config = GraphitiConfig()

    # Apply CLI overrides
    config.apply_cli_overrides(args)

    # Also apply legacy CLI args for backward compatibility
    if hasattr(args, 'destroy_graph'):
        config.destroy_graph = args.destroy_graph

    # Log configuration details
    logger.info('Using configuration:')
    logger.info(f'  - LLM: {config.llm.provider} / {config.llm.model}')
    logger.info(f'  - Embedder: {config.embedder.provider} / {config.embedder.model}')
    logger.info(f'  - Database: {config.database.provider}')
    logger.info(f'  - Group ID: {config.graphiti.group_id}')
    logger.info(f'  - Transport: {config.server.transport}')

    # Log graphiti-core version
    try:
        import graphiti_core

        graphiti_version = getattr(graphiti_core, '__version__', 'unknown')
        logger.info(f'  - Graphiti Core: {graphiti_version}')
    except Exception:
        # Check for Docker-stored version file
        version_file = Path('/app/.graphiti-core-version')
        if version_file.exists():
            graphiti_version = version_file.read_text().strip()
            logger.info(f'  - Graphiti Core: {graphiti_version}')
        else:
            logger.info('  - Graphiti Core: version unavailable')

    # Handle graph destruction if requested
    if hasattr(config, 'destroy_graph') and config.destroy_graph:
        logger.warning('Destroying all Graphiti graphs as requested...')
        temp_service = GraphitiService(config, SEMAPHORE_LIMIT)
        await temp_service.initialize()
        client = await temp_service.get_client()
        await clear_data(client.driver)
        logger.info('All graphs destroyed')

    # Initialize services
    graphiti_service = GraphitiService(config, SEMAPHORE_LIMIT)
    queue_service = QueueService()
    await graphiti_service.initialize()

    # Set global client for backward compatibility
    graphiti_client = await graphiti_service.get_client()
    semaphore = graphiti_service.semaphore

    # Initialize queue service with the client
    await queue_service.initialize(graphiti_client)

    # Set MCP server settings
    if config.server.host:
        mcp.settings.host = config.server.host
    if config.server.port:
        mcp.settings.port = config.server.port

    # Return MCP configuration for transport
    return config.server


async def run_mcp_server():
    """Run the MCP server in the current event loop."""
    # Log startup info - force immediate write
    logger.info('=' * 60)
    logger.info('MCP Server starting...')
    logger.info(f'Log file: {LOG_FILE.absolute()}')
    logger.info(f'Log file exists: {LOG_FILE.exists()}')
    logger.info(f'Log file writable: {os.access(LOG_FILE.parent if LOG_FILE.parent.exists() else LOG_FILE, os.W_OK)}')
    logger.info(f'Max log lines: {MAX_LOG_LINES}')
    logger.info('=' * 60)
    
    # Force flush all log handlers
    for handler in logging.getLogger().handlers:
        if hasattr(handler, 'flush'):
            handler.flush()
    sys.stderr.flush()
    
    # Initialize the server
    mcp_config = await initialize_server()

    # Run the server with configured transport
    logger.info(f'Starting MCP server with transport: {mcp_config.transport}')
    if mcp_config.transport == 'stdio':
        await mcp.run_stdio_async()
    elif mcp_config.transport == 'sse':
        logger.info(
            f'Running MCP server with SSE transport on {mcp.settings.host}:{mcp.settings.port}'
        )
        logger.info(f'Access the server at: http://{mcp.settings.host}:{mcp.settings.port}/sse')
        await mcp.run_sse_async()
    elif mcp_config.transport == 'http':
        # Use localhost for display if binding to 0.0.0.0
        display_host = 'localhost' if mcp.settings.host == '0.0.0.0' else mcp.settings.host
        logger.info(
            f'Running MCP server with streamable HTTP transport on {mcp.settings.host}:{mcp.settings.port}'
        )
        logger.info('=' * 60)
        logger.info('MCP Server Access Information:')
        logger.info(f'  Base URL: http://{display_host}:{mcp.settings.port}/')
        logger.info(f'  MCP Endpoint: http://{display_host}:{mcp.settings.port}/mcp/')
        logger.info('  Transport: HTTP (streamable)')

        # Show FalkorDB Browser UI access if enabled
        if os.environ.get('BROWSER', '1') == '1':
            logger.info(f'  FalkorDB Browser UI: http://{display_host}:3000/')

        logger.info('=' * 60)
        logger.info('For MCP clients, connect to the /mcp/ endpoint above')

        # Configure uvicorn logging to match our format
        configure_uvicorn_logging()

        await mcp.run_streamable_http_async()
    else:
        raise ValueError(
            f'Unsupported transport: {mcp_config.transport}. Use "sse", "stdio", or "http"'
        )


def main():
    """Main function to run the Graphiti MCP server."""
    try:
        # Run everything in a single event loop
        asyncio.run(run_mcp_server())
    except KeyboardInterrupt:
        logger.info('Server shutting down...')
    except Exception as e:
        logger.error(f'Error initializing Graphiti MCP server: {str(e)}')
        raise


if __name__ == '__main__':
    main()
