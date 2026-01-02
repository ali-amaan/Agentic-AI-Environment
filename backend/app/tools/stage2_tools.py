"""Tool definitions for Stage 2 Single Agent with Tools.

This module defines tools for Stage 2:
- code_interpreter: OpenAI's built-in sandboxed Python execution
- web_search: OpenAI's built-in web search tool
- Graphiti KG tools: Function tools for knowledge graph operations via MCP

Both built-in tools are executed automatically by OpenAI. Code Interpreter handles 
Python execution, data analysis, visualization, and file generation in a 
secure container environment. Web search provides real-time web access.

Graphiti tools (add_episode, search_nodes, search_facts, etc.) are function tools
that get executed by the Stage 2 function call loop against the Graphiti MCP server.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from typing import Any, Dict, List, Optional


# ---------------------------------------------------------------------------
# OpenAI tool schemas for Stage 2
# ---------------------------------------------------------------------------


def get_code_interpreter_tool(
    container_id: Optional[str] = None,
    file_ids: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """
    Return the Code Interpreter tool configuration.
    
    Per OpenAI docs, Code Interpreter requires a container with memory_limit.
    Supported values: 1g (default), 4g, 16g, 64g.
    
    Args:
        container_id: Optional existing container ID. If None, uses auto mode.
        file_ids: Optional list of file IDs to include in the container.
    """
    if container_id:
        return {
            "type": "code_interpreter",
            "container": container_id,
        }
    
    container_config: Dict[str, Any] = {
        "type": "auto",
        "memory_limit": "4g",
    }
    
    # Include file IDs for Code Interpreter to access (supports CSV, etc.)
    if file_ids:
        container_config["file_ids"] = file_ids
    
    return {
        "type": "code_interpreter",
        "container": container_config,
    }


def get_web_search_tool(
    user_location: Optional[Dict[str, str]] = None,
    allowed_domains: Optional[List[str]] = None,
    external_web_access: bool = True,
) -> Dict[str, Any]:
    """
    Return the web search built-in tool schema.
    
    Per OpenAI docs, web search is a built-in tool (not a function).
    The model decides when to search and what to search for.
    
    Args:
        user_location: Optional location dict with keys:
            - type: "approximate" (required)
            - country: Two-letter ISO country code (e.g., "US")
            - city: City name (e.g., "San Francisco")
            - region: Region/state name (e.g., "California")
            - timezone: IANA timezone (e.g., "America/Los_Angeles")
        allowed_domains: Optional list of domains to limit search results to.
            Up to 100 URLs, omit HTTP/HTTPS prefix (e.g., "openai.com").
        external_web_access: If False, uses cached/indexed results only.
            Default is True for live access.
    """
    tool: Dict[str, Any] = {
        "type": "web_search",
    }
    
    # Add user location for geography-specific results
    if user_location:
        tool["user_location"] = user_location
    
    # Add domain filtering
    if allowed_domains:
        tool["filters"] = {
            "allowed_domains": allowed_domains,
        }
    
    # Control live vs cached access
    if not external_web_access:
        tool["external_web_access"] = False
    
    return tool


# ---------------------------------------------------------------------------
# Graphiti Knowledge Graph Function Tool Schemas
# ---------------------------------------------------------------------------

# Set of all Graphiti tool names for easy lookup (must match actual Graphiti MCP server tool names)
GRAPHITI_TOOL_NAMES = frozenset([
    "initialize_schema",
    "add_memory",
    "search_nodes",
    "search_memory_facts",
    "get_episodes",
    "delete_episode",
    "get_entity_edge",
    "delete_entity_edge",
    "clear_graph",
    "get_status",
    "build_communities",
])


def get_graphiti_add_episode_tool() -> Dict[str, Any]:
    """
    Return the add_episode function tool schema.
    
    Adds an episode (text or JSON data) to the knowledge graph.
    The graph extracts entities, relationships, and facts from the content.
    """
    return {
        "type": "function",
        "name": "add_memory",
        "description": (
            "Add dataset insights or user-requested information to the knowledge graph. "
            "CRITICAL PREREQUISITE: You MUST call initialize_schema() FIRST before using this tool. "
            "If you get an error 'Knowledge graph schema not initialized', call initialize_schema() first. "
            "WORKFLOW: (1) Call initialize_schema() with group_id, (2) Wait for success confirmation, (3) Then use add_memory(). "
            "USE FOR: (1) Key insights and findings from dataset analysis (e.g., 'Revenue increased 20% in Q3'), "
            "(2) Statistical findings (e.g., 'Customer segment A has highest churn rate'), "
            "(3) Patterns discovered in the dataset, "
            "(4) When user explicitly requests: 'Create a knowledge graph', 'Build a KG', 'Store this in the graph', 'Save this to the knowledge graph'. "
            "NEVER USE FOR: Conversation messages, user questions, chat history, exploratory findings, temporary analysis steps. "
            "The graph automatically extracts entities, relationships, and facts from your content. "
            "Use descriptive names and detailed content to improve search quality. "
            "This stores durable knowledge that persists across sessions and can be queried later."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "name": {
                    "type": "string",
                    "description": "A descriptive name for this episode (e.g., 'Dataset Insight: Revenue Trends', 'Key Finding: Customer Segmentation', etc.)",
                },
                "episode_body": {
                    "type": "string",
                    "description": "The content to store. Should be dataset insights, analysis findings, or user-requested information. NEVER include conversation messages or chat history.",
                },
                "source": {
                    "type": "string",
                    "enum": ["text", "json"],
                    "description": "The format/source type. Use 'text' for plain text insights, 'json' for structured data findings. Do NOT use 'message' for conversation content.",
                },
                "source_description": {
                    "type": "string",
                    "description": "Description of the data source (e.g., 'Dataset analysis', 'Statistical finding', 'User-requested information', etc. including mention of dataset name)",
                },
                "group_id": {
                    "type": "string",
                    "description": "Namespace for the episode. If omitted, the session's group_id will be used automatically.",
                },
            },
            "required": ["name", "episode_body", "source", "source_description"],
            "additionalProperties": False,
        },
    }


def get_graphiti_search_nodes_tool() -> Dict[str, Any]:
    """
    Return the search_nodes function tool schema.
    
    Searches for entity nodes in the knowledge graph.
    """
    return {
        "type": "function",
        "name": "search_nodes",
        "description": (
            "Search the knowledge graph for entity nodes (entities, concepts, organizations, metrics, etc.). "
            "Use this to find existing knowledge about specific entities or topics that were previously stored. "
            "Returns node summaries with names, labels, summaries, and attributes. "
            "QUERYING TIPS: Use specific, descriptive queries (e.g., 'customer segments', 'revenue metrics', 'Q3 performance'). "
            "Use this when you need to find what entities exist in the knowledge graph or retrieve information about specific concepts. "
            "This is a read operation - no schema initialization needed, but data must exist from previous add_memory calls."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "query": {
                    "type": "string",
                    "description": "The search query to find relevant nodes (e.g., 'user preferences', 'revenue metrics', 'customer segments')",
                },
                "limit": {
                    "type": "integer",
                    "description": "Maximum number of results to return. Defaults to 10 if not specified.",
                },
                "group_id": {
                    "type": "string",
                    "description": "Namespace to search within. If omitted, the session's group_id will be used.",
                },
            },
            "required": ["query"],
            "additionalProperties": False,
        },
    }


def get_graphiti_search_facts_tool() -> Dict[str, Any]:
    """
    Return the search_facts function tool schema.
    
    Searches for facts (edges/relationships) in the knowledge graph.
    """
    return {
        "type": "function",
        "name": "search_memory_facts",
        "description": (
            "Search the knowledge graph for facts/relationships (edges) between entities. "
            "Use this to find specific relationships, connections, or facts that were previously stored. "
            "Returns relationship information showing how entities are connected (e.g., 'Company A acquired Company B', 'User prefers dark mode'). "
            "QUERYING TIPS: Use relationship-focused queries (e.g., 'revenue trends', 'customer preferences', 'company acquisitions', 'works at'). "
            "Use this when you need to understand relationships between entities or find specific facts/connections. "
            "This is a read operation - no schema initialization needed, but data must exist from previous add_memory calls."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "query": {
                    "type": "string",
                    "description": "The search query to find relevant facts/relationships (e.g., 'prefers dark mode', 'revenue increased', 'works at')",
                },
                "limit": {
                    "type": "integer",
                    "description": "Maximum number of results to return. Defaults to 10 if not specified.",
                },
                "group_id": {
                    "type": "string",
                    "description": "Namespace to search within. If omitted, the session's group_id will be used.",
                },
            },
            "required": ["query"],
            "additionalProperties": False,
        },
    }


def get_graphiti_get_episodes_tool() -> Dict[str, Any]:
    """
    Return the get_episodes function tool schema.
    
    Retrieves recent episodes from the knowledge graph.
    """
    return {
        "type": "function",
        "name": "get_episodes",
        "description": (
            "Get the most recent episodes (stored memories) from the knowledge graph. "
            "Episodes represent insights, findings, or data that were previously added using add_memory. "
            "Use this to retrieve context from previous sessions or see what information has been stored. "
            "Returns episodes with their names, content, creation dates, and source descriptions. "
            "Use this when you need to review what has been stored in the knowledge graph or retrieve recent insights. "
            "This is a read operation - no schema initialization needed, but data must exist from previous add_memory calls."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "limit": {
                    "type": "integer",
                    "description": "Maximum number of episodes to retrieve. Defaults to 10 if not specified.",
                },
                "group_id": {
                    "type": "string",
                    "description": "Namespace to retrieve from. If omitted, the session's group_id will be used.",
                },
            },
            "required": [],
            "additionalProperties": False,
        },
    }


def get_graphiti_delete_episode_tool() -> Dict[str, Any]:
    """
    Return the delete_episode function tool schema.
    """
    return {
        "type": "function",
        "name": "delete_episode",
        "description": (
            "Delete an episode from the knowledge graph by its UUID. "
            "Use this to remove outdated or incorrect information."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "uuid": {
                    "type": "string",
                    "description": "The UUID of the episode to delete",
                },
            },
            "required": ["uuid"],
            "additionalProperties": False,
        },
        "strict": True,
    }


def get_graphiti_get_entity_edge_tool() -> Dict[str, Any]:
    """
    Return the get_entity_edge function tool schema.
    """
    return {
        "type": "function",
        "name": "get_entity_edge",
        "description": (
            "Get a specific entity edge (relationship) by its UUID. "
            "Returns detailed information about the relationship."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "uuid": {
                    "type": "string",
                    "description": "The UUID of the entity edge to retrieve",
                },
            },
            "required": ["uuid"],
            "additionalProperties": False,
        },
        "strict": True,
    }


def get_graphiti_delete_entity_edge_tool() -> Dict[str, Any]:
    """
    Return the delete_entity_edge function tool schema.
    """
    return {
        "type": "function",
        "name": "delete_entity_edge",
        "description": (
            "Delete an entity edge (relationship) from the knowledge graph by its UUID. "
            "Use this to remove incorrect relationships."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "uuid": {
                    "type": "string",
                    "description": "The UUID of the entity edge to delete",
                },
            },
            "required": ["uuid"],
            "additionalProperties": False,
        },
        "strict": True,
    }


def get_graphiti_clear_graph_tool() -> Dict[str, Any]:
    """
    Return the clear_graph function tool schema.
    
    Note: The MCP server expects group_ids (list). The executor converts
    group_id (singular) to group_ids automatically.
    """
    return {
        "type": "function",
        "name": "clear_graph",
        "description": (
            "Clear all data from the knowledge graph for a specific group. "
            "WARNING: This is destructive and cannot be undone. Only use when "
            "explicitly requested by the user to reset the knowledge graph."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "group_id": {
                    "type": "string",
                    "description": "The group ID to clear. If omitted, the session's group_id will be used.",
                },
            },
            "required": [],
            "additionalProperties": False,
        },
    }


def get_graphiti_get_status_tool() -> Dict[str, Any]:
    """
    Return the get_status function tool schema.
    
    Note: The MCP server's get_status takes no arguments.
    """
    return {
        "type": "function",
        "name": "get_status",
        "description": (
            "Get the current status of the Graphiti MCP server and database connection. "
            "Use this to verify the knowledge graph service is available."
        ),
        "parameters": {
            "type": "object",
            "properties": {},
            "required": [],
            "additionalProperties": False,
        },
        "strict": True,
    }


def get_graphiti_initialize_schema_tool() -> Dict[str, Any]:
    """
    Return the initialize_schema function tool schema.
    
    Initializes the knowledge graph schema (indices and constraints).
    This MUST be called before using add_memory.
    """
    return {
        "type": "function",
        "name": "initialize_schema",
        "description": (
            "Initialize the knowledge graph schema - REQUIRED FIRST STEP before using add_memory. "
            "This creates the necessary database indices and constraints for the knowledge graph. "
            "MUST be called ONCE per group_id before the first add_memory call. "
            "If add_memory returns an error about schema not being initialized, call this first. "
            "This is a setup operation that prepares the database for storing knowledge graph data. "
            "The instruction parameter helps guide intelligent type discovery for your specific domain."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "dataset": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "name": {
                                "type": "string",
                                "description": "Name/identifier for this sample data item"
                            },
                            "content": {
                                "type": "string",
                                "description": "The content/text of the sample data item"
                            }
                        },
                        "required": ["name", "content"],
                        "additionalProperties": False
                    },
                    "description": "Optional list of sample data items for type discovery. Each item should be an object with 'name' and 'content' fields. Can be None or empty array for basic initialization.",
                },
                "instruction": {
                    "type": "string",
                    "description": "Description of the domain/knowledge area (e.g., 'Dataset analysis of customer data', 'Quran tafsir themes'). Helps guide type discovery.",
                },
                "group_id": {
                    "type": "string",
                    "description": "The group ID for this knowledge graph. Use the session's group_id.",
                },
            },
            "required": ["group_id"],
            "additionalProperties": False,
        },
    }


def get_graphiti_build_communities_tool() -> Dict[str, Any]:
    """
    Return the build_communities function tool schema.
    
    Builds communities of related entities using the Leiden clustering algorithm.
    """
    return {
        "type": "function",
        "name": "build_communities",
        "description": (
            "Build communities of related entities in the knowledge graph using the Leiden clustering algorithm. "
            "Communities group strongly connected entity nodes together and generate summaries that synthesize "
            "information across member entities. This provides high-level context about what the graph contains. "
            "IMPORTANT: This operation removes existing communities before creating new ones. "
            "USE WHEN: (1) After adding a significant batch of episodes to organize entities into groups, "
            "(2) When user asks to 'organize', 'cluster', or 'group' entities in the knowledge graph, "
            "(3) Periodically after adding many episodes to ensure optimal grouping. "
            "The resulting communities can be searched using search_nodes with community-related queries."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "group_id": {
                    "type": "string",
                    "description": "The group ID to scope community building. If omitted, builds communities for the session's group_id.",
                },
            },
            "required": [],
            "additionalProperties": False,
        },
    }


def get_graphiti_tools() -> List[Dict[str, Any]]:
    """
    Return all Graphiti knowledge graph function tool schemas.
    
    These tools allow the model to interact with a persistent knowledge graph
    for storing and retrieving facts, entities, and relationships.
    """
    return [
        get_graphiti_initialize_schema_tool(),  # Must be first - required before add_memory
        get_graphiti_get_status_tool(),
        get_graphiti_add_episode_tool(),
        get_graphiti_search_nodes_tool(),
        get_graphiti_search_facts_tool(),
        get_graphiti_get_episodes_tool(),
        get_graphiti_build_communities_tool(),  # Community clustering
        get_graphiti_delete_episode_tool(),
        get_graphiti_get_entity_edge_tool(),
        get_graphiti_delete_entity_edge_tool(),
        get_graphiti_clear_graph_tool(),
    ]


def is_graphiti_tool(tool_name: str) -> bool:
    """Check if a tool name is a Graphiti MCP tool."""
    return tool_name in GRAPHITI_TOOL_NAMES


def tool_schemas(
    container_id: Optional[str] = None,
    file_ids: Optional[List[str]] = None,
    web_search_location: Optional[Dict[str, str]] = None,
    web_search_domains: Optional[List[str]] = None,
    web_search_live: bool = True,
    include_graphiti: bool = False,
) -> List[Dict[str, Any]]:
    """
    Return all tool schemas for Stage 2.
    
    Args:
        container_id: Optional container ID for code interpreter.
        file_ids: Optional list of file IDs to include in the container.
        web_search_location: Optional user location for web search.
        web_search_domains: Optional list of allowed domains for web search.
        web_search_live: Whether to use live web access (default True).
        include_graphiti: Whether to include Graphiti KG tools (default False).
    """
    tools = [
        get_code_interpreter_tool(container_id, file_ids),
        get_web_search_tool(
            user_location=web_search_location,
            allowed_domains=web_search_domains,
            external_web_access=web_search_live,
        ),
    ]
    
    if include_graphiti:
        tools.extend(get_graphiti_tools())
    
    return tools


# ---------------------------------------------------------------------------
# Tool call parsing helpers
# ---------------------------------------------------------------------------


@dataclass
class ToolCall:
    """Represents a parsed tool call from the model."""
    name: str
    call_id: str
    arguments: Dict[str, Any]
    tool_type: str = "function"  # "function" or "code_interpreter"

    def to_approval_text(self) -> str:
        """Format for human approval display."""
        if self.tool_type == "code_interpreter":
            code = self.arguments.get("code", "")
            return f"**Run Python Code**\n```python\n{code}\n```"
        elif self.name == "search_web":
            query = self.arguments.get("query", "")
            num = self.arguments.get("num_results", 3)
            return f"**Web Search**\nQuery: {query}\nResults: {num}"
        else:
            return f"**{self.name}**\n{json.dumps(self.arguments, indent=2)}"


@dataclass
class CodeInterpreterCall:
    """Represents a code interpreter call from the model output."""
    call_id: str
    code: str
    container_id: Optional[str] = None

    def to_tool_call(self) -> ToolCall:
        return ToolCall(
            name="code_interpreter",
            call_id=self.call_id,
            arguments={"code": self.code},
            tool_type="code_interpreter",
        )


@dataclass
class ContainerFile:
    """Represents a file in a container."""
    file_id: str
    container_id: str
    filename: str
    mime_type: str = "application/octet-stream"

    @staticmethod
    def detect_mime_type(filename: str) -> str:
        """Detect MIME type from filename extension."""
        ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
        mime_map = {
            "png": "image/png",
            "jpg": "image/jpeg",
            "jpeg": "image/jpeg",
            "gif": "image/gif",
            "webp": "image/webp",
            "svg": "image/svg+xml",
            "pdf": "application/pdf",
            "csv": "text/csv",
            "json": "application/json",
            "txt": "text/plain",
            "md": "text/markdown",
            "html": "text/html",
            "xml": "application/xml",
            "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "zip": "application/zip",
        }
        return mime_map.get(ext, "application/octet-stream")


@dataclass
class WebSearchCall:
    """Represents a web search call from the model output."""
    call_id: str
    status: str
    action: Optional[Dict[str, Any]] = None

    def get_query(self) -> str:
        """Extract the search query if available."""
        if not self.action:
            return ""
        
        action_type = self.action.get("type", "")
        # Handle standard search action
        if action_type == "search":
            return self.action.get("query", "")
        # Handle find_in_page action (searches within a loaded page)
        elif action_type == "find_in_page":
            # find_in_page may have a query or pattern field
            return self.action.get("query", "") or self.action.get("pattern", "")
        # Handle find action (searches for pattern in page)
        elif action_type == "find":
            return self.action.get("pattern", "")
        
        return ""
    
    def get_sources(self) -> List[Dict[str, str]]:
        """Extract sources from the search action if available."""
        if not self.action:
            return []
        
        action_type = self.action.get("type", "")
        # Handle standard search action
        if action_type == "search":
            sources = self.action.get("sources", [])
            if isinstance(sources, list):
                return sources
        # For find_in_page and find actions, the URL is in the action itself
        elif action_type in ("find_in_page", "find", "open_page"):
            url = self.action.get("url", "")
            if url:
                return [{"type": "url", "url": url}]
        
        return []
    
    def get_action_type(self) -> str:
        """Get the action type (search, find_in_page, find, open_page, etc.)."""
        if not self.action:
            return ""
        return self.action.get("type", "")


@dataclass
class WebSearchCitation:
    """Represents a URL citation from web search results."""
    url: str
    title: str
    start_index: int
    end_index: int
    
    @staticmethod
    def from_annotation(annotation: Dict[str, Any]) -> Optional["WebSearchCitation"]:
        """Create a citation from a url_citation annotation."""
        if annotation.get("type") != "url_citation":
            return None
        return WebSearchCitation(
            url=annotation.get("url", ""),
            title=annotation.get("title", ""),
            start_index=annotation.get("start_index", 0),
            end_index=annotation.get("end_index", 0),
        )


def parse_web_search_call(item: Dict[str, Any]) -> Optional[WebSearchCall]:
    """Parse a web_search_call output item."""
    call_id = item.get("id", "")
    status = item.get("status", "")
    action = item.get("action")
    
    if call_id:
        return WebSearchCall(call_id=call_id, status=status, action=action)
    return None


def parse_function_call(item: Dict[str, Any]) -> Optional[ToolCall]:
    """Parse a function_call output item."""
    call_id = item.get("call_id", item.get("id", ""))
    name = item.get("name", "")
    args_raw = item.get("arguments", "{}")
    
    if isinstance(args_raw, str):
        try:
            args = json.loads(args_raw)
        except json.JSONDecodeError:
            args = {"raw": args_raw}
    else:
        args = args_raw or {}
    
    if name:
        return ToolCall(name=name, call_id=call_id, arguments=args, tool_type="function")
    return None


def parse_code_interpreter_call(item: Dict[str, Any]) -> Optional[CodeInterpreterCall]:
    """Parse a code_interpreter_call output item."""
    call_id = item.get("id", "")
    code = item.get("code", "")
    container_id = item.get("container_id")
    
    if code:
        return CodeInterpreterCall(call_id=call_id, code=code, container_id=container_id)
    return None


def extract_container_files(response: Dict[str, Any]) -> List[ContainerFile]:
    """
    Extract container file citations from model response.
    
    The response object has an 'output' key containing a list of output items.
    Files are cited in annotations within message content.
    
    Args:
        response: The full response dict from the API (with 'output' list)
        
    Returns:
        List of ContainerFile objects representing generated files
    """
    files = []
    output_items = response.get("output", [])
    
    for item in output_items:
        if item.get("type") == "message":
            for content in item.get("content", []):
                for annotation in content.get("annotations", []):
                    if annotation.get("type") == "container_file_citation":
                        filename = annotation.get("filename", "")
                        mime_type = ContainerFile.detect_mime_type(filename)
                        files.append(ContainerFile(
                            file_id=annotation.get("file_id", ""),
                            container_id=annotation.get("container_id", ""),
                            filename=filename,
                            mime_type=mime_type,
                        ))
        # Also check code_interpreter_call results for container_id
        elif item.get("type") == "code_interpreter_call":
            # Store container_id from code interpreter calls for later file fetching
            pass
    
    return files


def extract_text_from_output(output_items: List[Dict[str, Any]]) -> str:
    """Extract text content from model output items."""
    text_parts = []
    for item in output_items:
        if item.get("type") == "message":
            for content in item.get("content", []):
                if content.get("type") in ("output_text", "text"):
                    text = content.get("text", "")
                    if text:
                        text_parts.append(text)
    return "\n".join(text_parts)


def extract_sandbox_paths(text: str) -> List[str]:
    """
    Extract sandbox file paths from response text.
    
    The AI often references files with paths like:
    - sandbox:/mnt/data/filename.pdf
    - sandbox:/mnt/data/chart.png
    
    Args:
        text: The response text to parse
        
    Returns:
        List of unique file paths (without sandbox: prefix)
    """
    import re
    
    # Pattern to match sandbox:/mnt/data/filename paths
    # Also match plain /mnt/data/ paths
    patterns = [
        r'sandbox:(/mnt/data/[^\s\)\]\"\'\,]+)',  # sandbox:/mnt/data/file.ext
        r'\[.*?\]\(sandbox:(/mnt/data/[^\)]+)\)',  # markdown link format
        r'(?<![a-zA-Z:])(/mnt/data/[^\s\)\]\"\'\,]+)',  # plain /mnt/data/file.ext
    ]
    
    paths = set()
    for pattern in patterns:
        matches = re.findall(pattern, text)
        for match in matches:
            # Clean up the path
            path = match.strip()
            # Remove trailing punctuation
            path = path.rstrip('.,;:')
            if path:
                paths.add(path)
    
    return list(paths)


def extract_container_id_from_response(response: Dict[str, Any]) -> Optional[str]:
    """
    Extract container ID from the response.
    
    The container_id is typically found in code_interpreter_call items.
    
    Args:
        response: The full response dict
        
    Returns:
        Container ID or None if not found
    """
    output_items = response.get("output", [])
    
    for item in output_items:
        # Check code_interpreter_call for container_id
        if item.get("type") == "code_interpreter_call":
            container_id = item.get("container_id")
            if container_id:
                return container_id
        
        # Also check message annotations for container_id
        if item.get("type") == "message":
            for content in item.get("content", []):
                for annotation in content.get("annotations", []):
                    container_id = annotation.get("container_id")
                    if container_id:
                        return container_id
    
    return None


def extract_web_search_citations(response: Dict[str, Any]) -> List[WebSearchCitation]:
    """
    Extract URL citations from web search results in model response.
    
    When the model uses web search, citations appear as url_citation annotations
    in the message content.
    
    Args:
        response: The full response dict from the API
        
    Returns:
        List of WebSearchCitation objects representing cited URLs
    """
    citations = []
    output_items = response.get("output", [])
    
    for item in output_items:
        if item.get("type") == "message":
            for content in item.get("content", []):
                for annotation in content.get("annotations", []):
                    if annotation.get("type") == "url_citation":
                        citation = WebSearchCitation.from_annotation(annotation)
                        if citation:
                            citations.append(citation)
    
    return citations


def extract_web_search_calls(response: Dict[str, Any]) -> List[WebSearchCall]:
    """
    Extract web search calls from model response.
    
    Args:
        response: The full response dict from the API
        
    Returns:
        List of WebSearchCall objects
    """
    calls = []
    output_items = response.get("output", [])
    
    for item in output_items:
        if item.get("type") == "web_search_call":
            call = parse_web_search_call(item)
            if call:
                calls.append(call)
    
    return calls
