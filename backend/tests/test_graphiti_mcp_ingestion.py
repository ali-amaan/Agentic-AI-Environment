"""
Smoke test for Graphiti MCP ingestion.

This test validates end-to-end knowledge graph creation:
1. initialize_schema - sets up the graph schema
2. add_memory - ingests episodes
3. search_nodes - queries for entities
4. Direct Neo4j count - verifies data is persisted

Prerequisites:
- Graphiti MCP server running at http://localhost:4000/mcp/
- Neo4j database accessible (configured via env vars)

Usage:
    cd backend
    python -m pytest tests/test_graphiti_mcp_ingestion.py -v -s
    
Or run directly:
    cd backend
    python tests/test_graphiti_mcp_ingestion.py
"""

import asyncio
import logging
import os
import sys
import uuid
from datetime import datetime

# Add parent dir to path for imports
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)


async def smoke_test_graphiti_ingestion():
    """
    Run a complete smoke test of Graphiti ingestion flow.
    
    Returns True if all steps succeed, False otherwise.
    """
    from app.integrations.graphiti_mcp_client import GraphitiMcpClient
    from app.integrations.neo4j_client import Neo4jClient
    from app.config import get_settings
    
    settings = get_settings()
    
    # Generate unique test group_id to avoid conflicts
    test_group_id = f"smoke_test_{uuid.uuid4().hex[:8]}"
    logger.info(f"Starting smoke test with group_id: {test_group_id}")
    
    # Initialize clients
    mcp_client = GraphitiMcpClient(
        base_url=settings.graphiti_mcp_url,
        timeout=120.0,  # Longer timeout for ingestion
    )
    
    neo4j_client = Neo4jClient(
        uri=settings.neo4j_uri,
        user=settings.neo4j_user,
        password=settings.neo4j_password,
    )
    
    success = True
    
    try:
        # Connect to MCP
        logger.info("Connecting to Graphiti MCP server...")
        await mcp_client.connect()
        logger.info("Connected to MCP server")
        
        # Step 1: Initialize schema
        logger.info("Step 1: Initializing schema...")
        init_result = await mcp_client.call_tool("initialize_schema", {
            "instruction": "Smoke test for knowledge graph ingestion - testing companies and people",
            "group_id": test_group_id,
        })
        
        if not init_result.success:
            logger.error(f"Schema initialization failed: {init_result.error}")
            success = False
        else:
            logger.info(f"Schema initialized: {init_result.content}")
        
        # Step 2: Add episodes
        logger.info("Step 2: Adding test episodes...")
        
        # Add a few test episodes
        test_episodes = [
            {
                "name": "Smoke Test Episode 1",
                "episode_body": "Acme Corporation is a technology company founded by John Smith in 2020. The company is headquartered in San Francisco and specializes in AI solutions.",
                "source": "text",
                "source_description": "Smoke test data - company info",
                "group_id": test_group_id,
            },
            {
                "name": "Smoke Test Episode 2", 
                "episode_body": "Jane Doe is the CEO of Acme Corporation. She has 15 years of experience in the tech industry and previously worked at TechGiant Inc.",
                "source": "text",
                "source_description": "Smoke test data - person info",
                "group_id": test_group_id,
            },
        ]
        
        for episode in test_episodes:
            add_result = await mcp_client.call_tool("add_memory", episode)
            if not add_result.success:
                logger.error(f"Failed to add episode '{episode['name']}': {add_result.error}")
                success = False
            else:
                logger.info(f"Added episode: {episode['name']}")
        
        # Step 3: Wait for async processing
        # The MCP server queues episodes, so we need to wait for processing
        logger.info("Step 3: Waiting for async episode processing (30s)...")
        await asyncio.sleep(30)
        
        # Step 4: Search for nodes
        logger.info("Step 4: Searching for ingested nodes...")
        
        search_result = await mcp_client.call_tool("search_nodes", {
            "query": "Acme Corporation company technology",
            "group_ids": [test_group_id],
            "max_nodes": 20,
        })
        
        if not search_result.success:
            logger.error(f"Node search failed: {search_result.error}")
            success = False
        else:
            content = search_result.content
            if isinstance(content, dict):
                nodes = content.get("nodes", [])
                logger.info(f"Search returned {len(nodes)} nodes")
                for node in nodes[:5]:  # Show first 5
                    logger.info(f"  - {node.get('name', 'unnamed')}: {node.get('summary', '')[:100]}")
                if len(nodes) == 0:
                    logger.warning("No nodes found! Ingestion may have failed or is still processing.")
            else:
                logger.info(f"Search result: {content}")
        
        # Step 5: Get episodes
        logger.info("Step 5: Retrieving episodes...")
        episodes_result = await mcp_client.call_tool("get_episodes", {
            "group_ids": [test_group_id],
            "max_episodes": 10,
        })
        
        if not episodes_result.success:
            logger.error(f"Get episodes failed: {episodes_result.error}")
            success = False
        else:
            content = episodes_result.content
            if isinstance(content, dict):
                episodes = content.get("episodes", [])
                logger.info(f"Retrieved {len(episodes)} episodes")
                for ep in episodes[:5]:
                    logger.info(f"  - {ep.get('name', 'unnamed')}")
            else:
                logger.info(f"Episodes result: {content}")
        
        # Step 6: Direct Neo4j verification
        logger.info("Step 6: Verifying data in Neo4j directly...")
        try:
            await neo4j_client.connect()
            
            # Count nodes in our test group
            async with neo4j_client._driver.session() as session:
                result = await session.run(
                    "MATCH (n) WHERE n.group_id = $group_id RETURN count(n) as count",
                    group_id=test_group_id
                )
                record = await result.single()
                node_count = record["count"] if record else 0
                logger.info(f"Neo4j node count for group '{test_group_id}': {node_count}")
                
                # Also count all entities
                result = await session.run(
                    "MATCH (n:Entity) WHERE n.group_id = $group_id RETURN count(n) as count",
                    group_id=test_group_id
                )
                record = await result.single()
                entity_count = record["count"] if record else 0
                logger.info(f"Neo4j Entity count for group '{test_group_id}': {entity_count}")
                
                if entity_count > 0:
                    logger.info("SUCCESS: Entities were created in Neo4j!")
                else:
                    logger.warning("No entities found in Neo4j - ingestion may still be processing or failed.")
                    success = False
                    
        except Exception as e:
            logger.error(f"Neo4j verification failed: {e}")
            success = False
        
        # Cleanup: Optionally clear the test data
        logger.info("Step 7: Cleaning up test data...")
        clear_result = await mcp_client.call_tool("clear_graph", {
            "group_ids": [test_group_id],
        })
        if clear_result.success:
            logger.info(f"Cleaned up test group '{test_group_id}'")
        else:
            logger.warning(f"Failed to clean up: {clear_result.error}")
        
    except Exception as e:
        logger.exception(f"Smoke test failed with exception: {e}")
        success = False
    finally:
        # Cleanup
        try:
            await mcp_client.close()
        except Exception:
            pass
        try:
            await neo4j_client.close()
        except Exception:
            pass
    
    return success


def main():
    """Run the smoke test."""
    print("\n" + "="*60)
    print("Graphiti MCP Ingestion Smoke Test")
    print("="*60 + "\n")
    
    success = asyncio.run(smoke_test_graphiti_ingestion())
    
    print("\n" + "="*60)
    if success:
        print("RESULT: ALL TESTS PASSED")
    else:
        print("RESULT: SOME TESTS FAILED - Check logs above")
    print("="*60 + "\n")
    
    return 0 if success else 1


# Pytest compatibility
def test_graphiti_mcp_ingestion():
    """Pytest-compatible test function."""
    import pytest
    
    # Check if we can connect to the services
    from app.config import get_settings
    settings = get_settings()
    
    # Skip if services aren't configured
    if not settings.graphiti_enabled:
        pytest.skip("Graphiti not enabled")
    
    success = asyncio.run(smoke_test_graphiti_ingestion())
    assert success, "Smoke test failed - check logs for details"


if __name__ == "__main__":
    sys.exit(main())

