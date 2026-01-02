"""Neo4j Client for direct database queries.

This client provides async access to the Neo4j database for the 
frontend knowledge graph visualizer.
"""

from __future__ import annotations

import logging
from typing import Any, Dict, List, Optional, Tuple

from neo4j import AsyncGraphDatabase
from neo4j.exceptions import ServiceUnavailable, AuthError

logger = logging.getLogger(__name__)


class Neo4jClientError(Exception):
    """Exception raised for Neo4j client errors."""
    pass


class Neo4jClient:
    """
    Async client for Neo4j database operations.
    
    Used by the frontend knowledge graph visualizer to query
    nodes and relationships directly from Neo4j.
    """
    
    def __init__(
        self,
        uri: str = "bolt://localhost:7687",
        user: str = "neo4j",
        password: str = "",
    ) -> None:
        """
        Initialize the Neo4j client.
        
        Args:
            uri: Neo4j connection URI (bolt://...)
            user: Neo4j username
            password: Neo4j password
        """
        self._uri = uri
        self._user = user
        self._password = password
        self._driver = None
        self._initialized = False
    
    async def connect(self) -> None:
        """Establish connection to Neo4j."""
        if self._initialized:
            return
        
        try:
            self._driver = AsyncGraphDatabase.driver(
                self._uri,
                auth=(self._user, self._password),
            )
            # Verify connection
            await self._driver.verify_connectivity()
            self._initialized = True
            logger.info(f"Neo4j connected to {self._uri}")
        except AuthError as e:
            logger.error(f"Neo4j authentication failed: {e}")
            raise Neo4jClientError(f"Authentication failed: {e}")
        except ServiceUnavailable as e:
            logger.error(f"Neo4j service unavailable: {e}")
            raise Neo4jClientError(f"Service unavailable: {e}")
        except Exception as e:
            logger.error(f"Neo4j connection failed: {e}")
            raise Neo4jClientError(f"Connection failed: {e}")
    
    async def close(self) -> None:
        """Close the Neo4j connection."""
        if self._driver:
            await self._driver.close()
            self._driver = None
            self._initialized = False
            logger.info("Neo4j connection closed")
    
    async def check_has_data(self) -> bool:
        """
        Check if the knowledge graph has any data.
        
        Returns:
            True if the graph has nodes, False otherwise
        """
        if not self._initialized:
            await self.connect()
        
        try:
            async with self._driver.session() as session:
                result = await session.run("MATCH (n) RETURN count(n) as count LIMIT 1")
                record = await result.single()
                count = record["count"] if record else 0
                return count > 0
        except Exception as e:
            logger.error(f"Error checking graph data: {e}")
            return False
    
    async def clear_all_data(self) -> None:
        """
        Clear all data from the knowledge graph.
        
        WARNING: This is a destructive operation that cannot be undone.
        Deletes all nodes and relationships in the graph.
        """
        if not self._initialized:
            await self.connect()
        
        try:
            async with self._driver.session() as session:
                # Delete all nodes and relationships
                await session.run("MATCH (n) DETACH DELETE n")
                logger.info("All graph data cleared successfully")
        except Exception as e:
            logger.error(f"Error clearing graph data: {e}")
            raise Neo4jClientError(f"Clear operation failed: {e}")
    
    def _extract_node_data(self, node) -> Tuple[str, List[str], Dict[str, Any]]:
        """
        Extract data from a Neo4j Node object.
        
        Args:
            node: Neo4j Node object
            
        Returns:
            Tuple of (node_id, labels, properties)
        """
        # Neo4j Node objects have special accessors
        try:
            # Get properties as dict
            props = dict(node) if hasattr(node, '__iter__') else {}
            
            # Get labels - Node.labels returns a frozenset
            labels = list(node.labels) if hasattr(node, 'labels') else []
            
            # Get node ID - prefer uuid property, then element_id
            node_id = props.get("uuid") or props.get("id")
            if not node_id:
                node_id = str(node.element_id) if hasattr(node, 'element_id') else str(id(node))
            
            return str(node_id), labels, props
        except Exception as e:
            logger.warning(f"Error extracting node data: {e}")
            return str(id(node)), [], {}
    
    def _extract_relationship_data(self, rel) -> Tuple[str, Dict[str, Any]]:
        """
        Extract data from a Neo4j Relationship object.
        
        Args:
            rel: Neo4j Relationship object
            
        Returns:
            Tuple of (rel_type, properties)
        """
        try:
            # Get properties as dict
            props = dict(rel) if hasattr(rel, '__iter__') else {}
            
            # Get relationship type
            rel_type = rel.type if hasattr(rel, 'type') else props.get("name", "RELATES_TO")
            
            return str(rel_type), props
        except Exception as e:
            logger.warning(f"Error extracting relationship data: {e}")
            return "RELATES_TO", {}

    async def query_graph(self, limit: int = 150) -> Dict[str, Any]:
        """
        Query the knowledge graph for nodes and relationships.
        
        Args:
            limit: Maximum number of relationships to return
            
        Returns:
            Dictionary with 'nodes' and 'relationships' arrays
        """
        if not self._initialized:
            await self.connect()
        
        nodes: Dict[str, Dict[str, Any]] = {}
        relationships: List[Dict[str, Any]] = []
        
        try:
            async with self._driver.session() as session:
                # Query nodes and relationships
                # First get relationships to find connected nodes
                rel_query = f"""
                    MATCH (n)-[r]->(m)
                    RETURN n, r, m
                    LIMIT {limit}
                """
                result = await session.run(rel_query)
                records = [record async for record in result]
                
                for record in records:
                    # Process source node
                    n = record.get("n")
                    if n:
                        node_id, labels, props = self._extract_node_data(n)
                        if node_id not in nodes:
                            nodes[node_id] = self._format_node(props, labels, node_id)
                    
                    # Process target node
                    m = record.get("m")
                    if m:
                        node_id, labels, props = self._extract_node_data(m)
                        if node_id not in nodes:
                            nodes[node_id] = self._format_node(props, labels, node_id)
                    
                    # Process relationship
                    r = record.get("r")
                    if r and n and m:
                        source_id, _, _ = self._extract_node_data(n)
                        target_id, _, _ = self._extract_node_data(m)
                        rel_type, rel_props = self._extract_relationship_data(r)
                        relationships.append(self._format_relationship(rel_props, rel_type, source_id, target_id))
                
                # If no relationships found, try to get standalone nodes
                if not nodes:
                    node_query = f"""
                        MATCH (n)
                        RETURN n
                        LIMIT {limit}
                    """
                    result = await session.run(node_query)
                    records = [record async for record in result]
                    
                    for record in records:
                        n = record.get("n")
                        if n:
                            node_id, labels, props = self._extract_node_data(n)
                            if node_id not in nodes:
                                nodes[node_id] = self._format_node(props, labels, node_id)
                
                return {
                    "nodes": list(nodes.values()),
                    "relationships": relationships,
                }
                
        except Exception as e:
            logger.error(f"Error querying graph: {e}")
            raise Neo4jClientError(f"Query failed: {e}")
    
    def _format_node(self, node_props: Dict[str, Any], labels: List[str], node_id: str) -> Dict[str, Any]:
        """
        Format a Neo4j node for the frontend visualization.
        
        Args:
            node_props: Node properties dictionary
            labels: List of node labels
            node_id: The node ID
            
        Returns:
            Formatted node dictionary for @neo4j-nvl/react
        """
        # Extract properties, excluding embeddings
        properties = {}
        for key, value in node_props.items():
            if "embedding" not in key.lower():
                # Handle non-serializable types
                if isinstance(value, (str, int, float, bool, type(None))):
                    properties[key] = value
                elif isinstance(value, list):
                    # Filter out embedding arrays (usually large float arrays)
                    if not value or not isinstance(value[0], float) or len(value) < 100:
                        properties[key] = value
                else:
                    properties[key] = str(value)
        
        # Determine node type for styling
        if labels:
            node_type = labels[0]
        else:
            # Try to infer from properties
            if "source" in node_props:
                node_type = "Episodic"
            elif "summary" in node_props:
                node_type = "Entity"
            else:
                node_type = "Node"
        
        return {
            "id": node_id,
            "labels": labels if labels else [node_type],
            "properties": properties,
            "caption": properties.get("name", properties.get("content", node_id[:20])),
        }
    
    def _format_relationship(
        self, 
        rel_props: Dict[str, Any], 
        rel_type: str,
        source_id: str, 
        target_id: str
    ) -> Dict[str, Any]:
        """
        Format a Neo4j relationship for the frontend visualization.
        
        Args:
            rel_props: Relationship properties dictionary
            rel_type: The relationship type
            source_id: Source node ID
            target_id: Target node ID
            
        Returns:
            Formatted relationship dictionary for @neo4j-nvl/react
        """
        # Extract properties, excluding embeddings
        properties = {}
        for key, value in rel_props.items():
            if "embedding" not in key.lower():
                if isinstance(value, (str, int, float, bool, type(None))):
                    properties[key] = value
                elif isinstance(value, list):
                    if not value or not isinstance(value[0], float) or len(value) < 100:
                        properties[key] = value
                else:
                    properties[key] = str(value)
        
        return {
            "id": f"{source_id}-{target_id}-{rel_type}",
            "from": source_id,
            "to": target_id,
            "type": rel_type,
            "properties": properties,
            "caption": properties.get("fact", rel_type),
        }


# Singleton instance for the application
_neo4j_client: Optional[Neo4jClient] = None


def get_neo4j_client(
    uri: str = "bolt://localhost:7687",
    user: str = "neo4j", 
    password: str = "",
) -> Neo4jClient:
    """
    Get or create the Neo4j client singleton.
    
    Args:
        uri: Neo4j connection URI
        user: Neo4j username
        password: Neo4j password
        
    Returns:
        Neo4jClient instance
    """
    global _neo4j_client
    if _neo4j_client is None:
        _neo4j_client = Neo4jClient(uri, user, password)
    return _neo4j_client


async def close_neo4j_client() -> None:
    """Close the Neo4j client singleton."""
    global _neo4j_client
    if _neo4j_client:
        await _neo4j_client.close()
        _neo4j_client = None

