"""Graphiti MCP Client for interacting with the Graphiti knowledge graph server.

This client uses the official MCP Python SDK to communicate with a locally
running Graphiti MCP server via the streamable HTTP transport.
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass
from typing import Any, Dict, List, Optional

from mcp import ClientSession
from mcp.client.streamable_http import streamablehttp_client

logger = logging.getLogger(__name__)


@dataclass
class McpToolResult:
    """Result from an MCP tool call."""

    success: bool
    content: Any = None
    error: Optional[str] = None
    is_error: bool = False

    def to_dict(self) -> Dict[str, Any]:
        """Convert to dictionary for JSON serialization."""
        return {
            "success": self.success,
            "content": self.content,
            "error": self.error,
            "is_error": self.is_error,
        }

    def to_json(self) -> str:
        """Convert to JSON string."""
        return json.dumps(self.to_dict(), default=str)


@dataclass
class McpTool:
    """MCP tool definition."""

    name: str
    description: str
    input_schema: Dict[str, Any]


class GraphitiMcpClient:
    """
    Client for communicating with the Graphiti MCP server.

    Uses the official MCP Python SDK with streamable HTTP transport.

    Example:
        async with GraphitiMcpClient("http://localhost:4000/mcp/") as client:
            tools = await client.list_tools()
            result = await client.call_tool("get_status", {})
    """

    # Graphiti MCP tool names (as defined in the server)
    GRAPHITI_TOOLS = frozenset([
        "add_memory",
        "search_nodes",
        "search_memory_facts",
        "get_episodes",
        "delete_episode",
        "delete_entity_edge",
        "get_entity_edge",
        "clear_graph",
        "get_status",
    ])

    def __init__(
        self,
        base_url: str = "http://localhost:4000/mcp/",
        timeout: float = 60.0,
    ) -> None:
        """
        Initialize the Graphiti MCP client.

        Args:
            base_url: Base URL for the MCP server endpoint
            timeout: Request timeout in seconds
        """
        self._base_url = base_url.rstrip("/") + "/"
        self._timeout = timeout
        self._initialized = False
        self._session: Optional[ClientSession] = None
        self._context_manager = None
        self._tools_cache: List[McpTool] = []

    async def __aenter__(self) -> "GraphitiMcpClient":
        """Enter async context manager."""
        await self.connect()
        return self

    async def __aexit__(self, exc_type, exc_val, exc_tb) -> None:
        """Exit async context manager."""
        await self.close()

    async def connect(self) -> None:
        """Connect to the MCP server and initialize the session."""
        if self._initialized:
            return

        try:
            self._context_manager = streamablehttp_client(
                self._base_url,
                timeout=self._timeout,
            )
            read, write, self._get_session_id = await self._context_manager.__aenter__()
            
            self._session_context = ClientSession(read, write)
            self._session = await self._session_context.__aenter__()
            
            await self._session.initialize()
            self._initialized = True
            logger.info(f"MCP connected to {self._base_url}, session: {self._get_session_id()}")
        except Exception as e:
            logger.error(f"Failed to connect to MCP server: {e}")
            raise McpError(f"Failed to connect: {e}")

    async def close(self) -> None:
        """Close the MCP connection."""
        if not self._initialized:
            return
        
        # Reset state first to prevent further operations
        self._initialized = False
        self._session = None
        
        # Clean up session context
        if self._session_context:
            try:
                await self._session_context.__aexit__(None, None, None)
            except RuntimeError as e:
                # Ignore cancel scope errors - they happen when cleanup is in different task
                if "cancel scope" not in str(e).lower():
                    logger.warning(f"Error closing session context: {e}")
            except Exception as e:
                logger.warning(f"Error closing session context: {e}")
            finally:
                self._session_context = None
        
        # Clean up context manager
        if self._context_manager:
            try:
                await self._context_manager.__aexit__(None, None, None)
            except RuntimeError as e:
                # Ignore cancel scope errors - they're harmless cleanup issues
                if "cancel scope" not in str(e).lower():
                    logger.warning(f"Error closing context manager: {e}")
            except Exception as e:
                logger.warning(f"Error closing context manager: {e}")
            finally:
                self._context_manager = None

    async def initialize(self) -> Dict[str, Any]:
        """Initialize the MCP connection (connects if not already connected)."""
        if not self._initialized:
            await self.connect()
        return {"status": "initialized", "session_id": self._get_session_id()}

    async def list_tools(self, force_refresh: bool = False) -> List[McpTool]:
        """List available tools from the MCP server."""
        if self._tools_cache and not force_refresh:
            return self._tools_cache

        if not self._initialized:
            await self.connect()

        result = await self._session.list_tools()
        
        self._tools_cache = [
            McpTool(
                name=t.name,
                description=t.description or "",
                input_schema=t.inputSchema if hasattr(t, 'inputSchema') else {},
            )
            for t in result.tools
        ]

        logger.info(f"MCP tools available: {[t.name for t in self._tools_cache]}")
        return self._tools_cache

    async def call_tool(
        self, name: str, arguments: Dict[str, Any]
    ) -> McpToolResult:
        """
        Call an MCP tool.

        Args:
            name: The tool name (e.g., "add_memory", "search_nodes")
            arguments: The tool arguments as a dictionary

        Returns:
            McpToolResult with the tool's response
        """
        if not self._initialized:
            await self.connect()

        # Log tool call with full arguments (truncate long values for readability)
        args_str = json.dumps(arguments, default=str)
        args_preview = args_str[:500] + "..." if len(args_str) > 500 else args_str
        logger.info(f"TOOL CALL REQUEST: MCP call_tool(name='{name}', arguments={args_preview})")

        try:
            result = await self._session.call_tool(name, arguments)

            # Extract content from the result
            content = None
            if result.content:
                for item in result.content:
                    if hasattr(item, 'text'):
                        text = item.text
                        # Try to parse as JSON
                        try:
                            content = json.loads(text)
                        except json.JSONDecodeError:
                            content = text
                        break

            is_error = result.isError if hasattr(result, 'isError') else False

            # Log result summary
            if is_error:
                error_info = content.get('error', 'Unknown error') if isinstance(content, dict) else str(content)[:200]
                logger.error(f"TOOL CALL RESULT: {name} - FAILED: {error_info}")
            else:
                # Log success with result summary
                if isinstance(content, dict):
                    if 'message' in content:
                        logger.info(f"TOOL CALL RESULT: {name} - SUCCESS: {content.get('message', '')[:200]}")
                    elif 'nodes' in content:
                        node_count = len(content.get('nodes', []))
                        logger.info(f"TOOL CALL RESULT: {name} - SUCCESS: returned {node_count} nodes")
                    elif 'facts' in content:
                        fact_count = len(content.get('facts', []))
                        logger.info(f"TOOL CALL RESULT: {name} - SUCCESS: returned {fact_count} facts")
                    elif 'episodes' in content:
                        episode_count = len(content.get('episodes', []))
                        logger.info(f"TOOL CALL RESULT: {name} - SUCCESS: returned {episode_count} episodes")
                    else:
                        logger.info(f"TOOL CALL RESULT: {name} - SUCCESS: {str(content)[:200]}")
                else:
                    logger.info(f"TOOL CALL RESULT: {name} - SUCCESS: {str(content)[:200] if content else 'No content'}")

            return McpToolResult(
                success=not is_error,
                content=content,
                is_error=is_error,
            )

        except Exception as e:
            logger.error(f"TOOL CALL RESULT: {name} - EXCEPTION: {str(e)}")
            return McpToolResult(
                success=False,
                error=str(e),
                is_error=True,
            )

    async def health_check(self) -> bool:
        """Check if the MCP server is reachable and responding."""
        try:
            result = await self.call_tool("get_status", {})
            return result.success
        except Exception as e:
            logger.warning(f"MCP health check failed: {e}")
            return False

    @classmethod
    def is_graphiti_tool(cls, tool_name: str) -> bool:
        """Check if a tool name is a Graphiti MCP tool."""
        return tool_name in cls.GRAPHITI_TOOLS


class McpError(Exception):
    """Exception raised for MCP protocol errors."""

    def __init__(self, message: str, code: int = -32000) -> None:
        super().__init__(message)
        self.code = code

    def __str__(self) -> str:
        return f"McpError({self.code}): {super().__str__()}"
