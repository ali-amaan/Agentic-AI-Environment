"""Stage 2: Single Agent with Tools.

This stage implements a fully autonomous data analyst agent that uses
OpenAI's Code Interpreter and Web Search tools to analyze datasets,
plus Graphiti knowledge graph tools for persistent memory.

No human approval required - the agent executes analysis directly.
"""

from __future__ import annotations

import base64
import json
import logging
from textwrap import dedent
from typing import Any, Dict, List, Optional, Tuple, TYPE_CHECKING

from ...config import get_settings
from ...core import StageContext, StageProtocol
from ...core.data import DataService
from ...core.tools import ContainerFileManager
from ...core.messaging import MessagingService
from ...core.container_sync import ContainerFileSyncService
from ...core.container_keepalive import get_global_keepalive
from ...integrations.graphiti_mcp_client import GraphitiMcpClient, McpError
from ...openai_responses_http import responses_stream, OpenAIResponsesHTTPError
from ...tools.stage2_tools import (
    ContainerFile,
    extract_container_files,
    extract_sandbox_paths,
    extract_container_id_from_response,
    extract_web_search_citations,
    extract_web_search_calls,
    is_graphiti_tool,
    parse_function_call,
    tool_schemas,
)

if TYPE_CHECKING:
    from ...sessions.store import SessionStore

logger = logging.getLogger(__name__)


class Stage2HILSingle(StageProtocol):
    """
    Single Agent with Tools - Autonomous data analyst.

    This agent autonomously analyzes data using:
    - Code Interpreter (Python) for data analysis, statistics, visualization
    - Web Search for external context when needed
    - Graphiti Knowledge Graph tools for persistent memory (optional)
    
    Sheridan Level: 5-6 (Computer executes automatically, human informed)
    """

    MAX_ITERATIONS = 10  # Maximum iterations for complex analyses
    MAX_TOOL_LOOPS = 5   # Maximum function call loops to prevent infinite loops

    def __init__(self, context: StageContext) -> None:
        super().__init__(context)
        self._final_report: str = ""
        self._data = DataService(context.dataset_text)
        self._messaging = MessagingService(
            manager=context.manager,
            session_id=context.session_id,
            stage=context.stage,
            run_id=context.run_id,
            traces_enabled=context.traces_enabled,
        )
        self._settings = get_settings()
        self._file_manager = ContainerFileManager(self._settings.openai_api_key or "")
        self._container_id: Optional[str] = None
        self._dataset_file_id: Optional[str] = context.openai_file_id
        self._generated_files: List[Dict[str, Any]] = []
        self._session_store: "SessionStore" = context.session_store
        self._session_id = context.session_id
        self._group_id = context.effective_group_id
        
        # Initialize Graphiti MCP client if enabled
        self._graphiti_enabled = self._settings.graphiti_enabled
        self._graphiti_client: Optional[GraphitiMcpClient] = None
        if self._graphiti_enabled:
            self._graphiti_client = GraphitiMcpClient(
                base_url=self._settings.graphiti_mcp_url,
                timeout=60.0,
            )
        
        # Initialize container file sync service
        self._container_sync = ContainerFileSyncService(
            api_key=self._settings.openai_api_key or "",
            session_store=self._session_store,
            )
        
        # Initialize container keep-alive service
        self._keepalive = None
        if self._settings.openai_api_key:
            self._keepalive = get_global_keepalive(self._settings.openai_api_key)

    async def run(self, task: str) -> None:
        """Execute the agentic analysis workflow."""
        logger.info(f"Stage 2 run() called with task: {task[:100]}...")
        
        await self._messaging.stream_log(
            "stage2_start",
            "🤖 Stage 2 Agentic Analyst started",
            agent="Analyst",
        )

        # Log dataset file status
        if self._dataset_file_id:
            await self._messaging.stream_log(
                "dataset_ready",
                f"📊 Dataset ready (file_id: {self._dataset_file_id[:20]}...)",
                agent="Analyst",
            )
        else:
            await self._messaging.stream_log(
                "dataset_text_only",
                "📄 Dataset available as text context",
                agent="Analyst",
            )

        # Log Graphiti status
        if self._graphiti_enabled and self._graphiti_client:
            await self._messaging.stream_log(
                "graphiti_enabled",
                f"🧠 Knowledge Graph enabled (group: {self._group_id[:20]}...)",
                agent="Analyst",
            )
        else:
            await self._messaging.stream_log(
                "graphiti_disabled",
                "📝 Knowledge Graph disabled",
                agent="Analyst",
            )

        # Set status to running
        await self._messaging.emit_status(
            agent="Analyst",
            status="running",
            label="Analyzing data...",
        )

        # Execute the analysis
        try:
            result = await self._execute_analysis(task)
            
            if result:
                self._final_report = result
            else:
                await self._messaging.send_chat(
                    "Analysis stalled. Retry once again.",
                    sender="assistant",
                )
                self._final_report = "Analysis stalled."

            # Sync ALL files from container before sending
            await self._sync_container_files()

            # Send any generated files
            await self._send_generated_files()

            await self._messaging.emit_status(
                agent="Analyst",
                status="done",
                label="Analysis complete",
            )

        except Exception as e:
            logger.exception(f"Stage 2 error: {e}")
            await self._messaging.stream_log(
                "error",
                f"❌ Error during analysis: {str(e)[:200]}",
                agent="Analyst",
            )
            await self._messaging.emit_status(
                agent="Analyst",
                status="error",
                label="Analysis failed",
            )
            self._final_report = f"Error: {str(e)}"
        finally:
            # Clean up Graphiti client to prevent cancel scope errors
            if self._graphiti_client:
                try:
                    await self._graphiti_client.close()
                except Exception as e:
                    # Ignore cancel scope errors - they're harmless cleanup issues
                    if "cancel scope" not in str(e).lower():
                        logger.warning(f"Error closing Graphiti client: {e}")
                finally:
                    self._graphiti_client = None
            
            # Clean up container sync service
            if self._container_sync:
                try:
                    await self._container_sync.close()
                except Exception as e:
                    logger.warning(f"Error closing container sync service: {e}")

        await self._messaging.stream_log(
            "stage2_complete",
            f"✅ Stage 2 complete. Generated {len(self._generated_files)} files.",
            agent="Analyst",
        )

    async def _execute_analysis(self, task: str) -> str:
        """Execute the analysis with Code Interpreter, Web Search, and Graphiti KG tools."""
        has_dataset = bool(self._data.dataset_text.strip())
        dataset_ctx = self._data.context() if has_dataset else ""

        # Build system prompt with optional Graphiti section
        kg_section = ""
        if self._graphiti_enabled:
            kg_section = """
    
    ═══════════════════════════════════════════════════════════════
    KNOWLEDGE GRAPH TOOLS (Graphiti) - QUERYABLE PERSISTENT GRAPH
    ═══════════════════════════════════════════════════════════════
    
    You have access to TWO types of knowledge graphs:
    
    1. **QUERYABLE KNOWLEDGE GRAPH (Graphiti)** - Use Graphiti tools:
       - Persistent, queryable knowledge graph stored in Neo4j
       - Can answer questions later using search_nodes and search_memory_facts
       - Automatically extracts entities and relationships from data
       - Use when user wants to:
         * "Create a knowledge graph" (implies queryable)
         * "Build a knowledge graph I can query"
         * "Store this so I can ask questions later"
         * Build a persistent, searchable representation of the dataset
    
    2. **VISUALIZATION GRAPH (Python)** - Use Code Interpreter:
       - Static visualization using NetworkX, matplotlib, plotly, etc.
       - Just for viewing/displaying relationships
       - NOT queryable, NOT persistent
       - Use when user wants to:
         * "Visualize the relationships"
         * "Show me a graph diagram"
         * "Create a network visualization"
         * Just wants to see the graph structure visually
    
    **CRITICAL RULES FOR STORING INFORMATION IN GRAPHITI:**
    - ONLY store insights, findings, and knowledge derived from the DATASET analysis
    - ONLY store information when the user EXPLICITLY asks you to save something to the knowledge graph
    - NEVER store conversation messages, user questions, or chat history
    - NEVER store exploratory findings or temporary analysis steps
    - NEVER store user preferences or comments unless explicitly requested
    
    **CRITICAL: KNOWLEDGE GRAPH CREATION WORKFLOW**
    
    STEP 1: SCHEMA INITIALIZATION (REQUIRED FIRST)
    - BEFORE using `add_memory`, you MUST first call `initialize_schema()` to set up the knowledge graph
    - `initialize_schema()` creates the necessary database indices and constraints
    - If you try to use `add_memory` without initializing the schema, you will get an error
    - Workflow:
      1. Determine the group_id (usually the session ID or "main")
      2. Call `initialize_schema(dataset=None, instruction="Description of your domain/knowledge area", group_id="your_group_id")`
      3. Wait for confirmation that schema is initialized (you'll get a success message)
      4. Then proceed to STEP 2
    
    STEP 2: STORING INFORMATION
    - After schema is initialized, use `add_memory()` to store insights
    - Each `add_memory` call stores one episode (insight/finding)
    - The graph automatically extracts entities and relationships from your content
    - Use descriptive names and detailed content for better search results
    
    STEP 3: QUERYING INFORMATION
    - Use `search_nodes()` to find entities (concepts, organizations, metrics, etc.)
    - Use `search_memory_facts()` to find relationships and facts between entities
    - Use `get_episodes()` to retrieve recent stored episodes
    - These are read operations - no schema needed, but data must exist from add_memory calls
    
    **KNOWLEDGE GRAPH CREATION & STORAGE:**
    
    TOOL 1: `initialize_schema` - REQUIRED FIRST STEP
    - PURPOSE: Set up the knowledge graph database schema (indices and constraints)
    - WHEN: Before the first `add_memory` call for a group_id
    - HOW OFTEN: Once per group_id (schema is shared across groups, but call it to ensure it exists)
    - Parameters:
      * `dataset`: Optional list of sample data for type discovery (can be None for basic initialization)
      * `instruction`: Description of your domain/knowledge area (e.g., "Dataset analysis of customer data", "Quran tafsir themes and sub-themes")
      * `group_id`: The group ID for this knowledge graph (use session ID or "main")
    - Example: `initialize_schema(dataset=None, instruction="Dataset analysis of customer reviews showing sentiment and product categories", group_id="main")`
    - Returns: Confirmation message with entity_type_count and edge_type_count
    
    TOOL 2: `add_memory` - Store insights and findings
    - PURPOSE: Add dataset insights, analysis findings, or user-requested information to the knowledge graph
    - REQUIRES: Schema must be initialized first using `initialize_schema()`
    - WHEN TO USE:
      * User explicitly says: "Create a knowledge graph", "Build a KG", "Store this in the graph", "Save this to the knowledge graph"
      * Key insights from dataset analysis (e.g., "Revenue increased 20% in Q3", "Top 3 customer segments identified")
      * Statistical findings (e.g., "Customer segment A has highest churn rate at 15%")
      * Patterns discovered (e.g., "Sales peak in Q4 across all regions")
      * Structured information that should be queryable later
    - WHEN NOT TO USE:
        * Conversation messages or chat history
        * User questions or requests
      * Exploratory analysis steps or temporary findings
      * Intermediate calculations or work-in-progress
    - BEST PRACTICES:
      * Use descriptive names (e.g., "Dataset Insight: Revenue Trends Q3", "Key Finding: Customer Segmentation")
      * Provide detailed, structured content for better entity extraction
      * Use source="json" for structured data, source="text" for narrative insights
      * Include source_description mentioning the dataset name
    - ERROR HANDLING: If you get "Knowledge graph schema not initialized" error, call `initialize_schema()` first
    
    **QUERYING THE KNOWLEDGE GRAPH:**
    
    These tools let you retrieve and search information that was previously stored using `add_memory`.
    No schema initialization needed for these - they're read operations. However, data must exist from previous `add_memory` calls.
    
    TOOL 3: `search_nodes` - Find entities
    - PURPOSE: Search for entity nodes (concepts, organizations, metrics, people, etc.) in the knowledge graph
    - WHEN TO USE: When you need to find what entities exist or retrieve information about specific concepts
    - QUERY TIPS:
      * Use specific, descriptive queries: "customer segments", "revenue metrics", "Q3 performance", "product categories"
      * Be specific about what you're looking for
      * Use domain-specific terms from your dataset
    - Parameters:
      * `query`: Your search query (string)
      * `group_id`: The group ID to search (e.g., "main")
      * `limit`: Maximum results (default 10, use higher for comprehensive searches)
    - Returns: List of nodes with names, labels, summaries, and attributes
    - Example: `search_nodes(query="customer segments", group_id="main", limit=20)`
    
    TOOL 4: `search_memory_facts` - Find relationships
    - PURPOSE: Search for facts/relationships (edges) between entities in the knowledge graph
    - WHEN TO USE: When you need to understand relationships, connections, or facts between entities
    - QUERY TIPS:
      * Use relationship-focused queries: "revenue trends", "customer preferences", "company acquisitions", "works at", "located in"
      * Think about how entities relate to each other
      * Use action verbs or relationship terms
    - Parameters:
      * `query`: Your search query (string)
      * `group_id`: The group ID to search (e.g., "main")
      * `limit`: Maximum results (default 10, use higher for comprehensive searches)
    - Returns: List of relationships showing how entities are connected
    - Example: `search_memory_facts(query="revenue increased", group_id="main", limit=20)`
    
    TOOL 5: `get_episodes` - Retrieve stored episodes
    - PURPOSE: Get the most recent episodes (stored memories) from the knowledge graph
    - WHEN TO USE: When you need to review what has been stored or retrieve recent insights
    - Parameters:
      * `group_id`: The group ID (e.g., "main")
      * `limit`: Maximum episodes to retrieve (default 10)
    - Returns: List of episodes with names, content, creation dates, and source descriptions
    - Example: `get_episodes(group_id="main", limit=20)`
    
    **MAINTENANCE** (rarely needed):
    - `get_status`: Check if the knowledge graph service is available and connected
      - No parameters required
      - Use this to verify the service is running before other operations
    
    - `delete_episode`, `delete_entity_edge`: Remove incorrect information
      - Parameters: `uuid` (UUID of the episode or edge to delete)
      - Use sparingly and only when information is incorrect
    
    - `clear_graph`: Reset the graph (DESTRUCTIVE - only when explicitly requested)
      - Parameters: `group_ids` (list of group IDs to clear)
      - WARNING: This deletes ALL data for the specified group IDs
    
    **DECISION GUIDE - WHEN TO USE WHICH APPROACH:**
    
    USE GRAPHITI (Knowledge Graph Tools) WHEN:
    - User says: "create a knowledge graph", "build a KG", "store this in the graph", "save this to the knowledge graph"
    - User wants: "queryable knowledge graph", "persistent graph", "graph I can search later"
    - Goal: Store information for later querying, build a searchable knowledge base
    - Workflow: initialize_schema() → add_memory() → search_nodes() / search_memory_facts()
    
    USE PYTHON VISUALIZATION (Code Interpreter) WHEN:
    - User says: "visualize the relationships", "show me a graph diagram", "create a network visualization"
    - User wants: Just to see relationships visually, static diagram, one-time visualization
    - Goal: Visual representation only, no persistence or querying needed
    - Tools: NetworkX, matplotlib, plotly for creating graph visualizations
    
    **COMPLETE KNOWLEDGE GRAPH WORKFLOW EXAMPLE:**
    1. User requests: "Create a knowledge graph from this dataset"
    2. You: Call `initialize_schema(instruction="Dataset analysis of [dataset name]", group_id="main")`
    3. You: Wait for success confirmation
    4. You: Analyze dataset and identify key insights
    5. You: Call `add_memory()` for each key insight/finding
    6. User later asks: "What customer segments exist?"
    7. You: Call `search_nodes(query="customer segments", group_ids=["main"], max_nodes=10)`
    8. You: Present results to user
    
    **VISUALIZING THE GRAPHITI KNOWLEDGE GRAPH:**
    If the user wants to visualize the Graphiti knowledge graph itself (not just dataset relationships):
    1. Query Graphiti to get ALL nodes: Use `search_nodes(query="*", group_id="main", limit=10000)` to get maximum entities
    2. Query Graphiti to get ALL relationships: Use `search_memory_facts(query="*", group_id="main", limit=10000)` to get maximum relationships
    3. Use Code Interpreter to create an interactive Plotly visualization:
       - Use NetworkX to calculate graph layout: `pos = nx.spring_layout(G)`
       - Use Plotly (plotly.graph_objects) to create interactive graph
       - Create edge traces and node traces with hover information
       - Color nodes by entity type (Person=#FFB6C1, Organization=#87CEEB, Concept=#98FB98, Metric=#F0E68C, Other=#D3D3D3)
       - Add interactive features: hover tooltips, zoom, pan, drag
       - Save as HTML: `fig.write_html('knowledge_graph.html')` for full interactivity
       - Show statistics: total nodes and edges in the title
    
    The Graphiti knowledge graph automatically extracts entities and relationships from episodes.
    All operations are scoped to this session's namespace (group_id).
    
    **KNOWLEDGE GRAPH BEST PRACTICES:**
    
    1. **Initialization**: Always call `initialize_schema()` first with a descriptive instruction about your domain
    2. **Storage**: Use `add_memory()` for structured, meaningful insights - not every finding, only key insights
    3. **Naming**: Use descriptive names that clearly indicate the content (e.g., "Dataset Insight: [Topic]", "Key Finding: [Finding]")
    4. **Content Quality**: Provide detailed, structured content - the more context, the better the entity extraction
    5. **Querying**: Use specific queries with domain terms - vague queries return less relevant results
    6. **Grouping**: Use consistent group_id (usually session ID or "main") for related information
    
    **COMMON WORKFLOWS:**
    
    Workflow A: Creating a Knowledge Graph from Dataset Analysis
    1. User: "Create a knowledge graph from this dataset"
    2. You: `initialize_schema(instruction="Dataset analysis of [dataset name] focusing on [key aspects]", group_id="main")`
    3. You: Analyze dataset, identify key insights
    4. You: `add_memory()` for each major insight/finding
    5. User: "What insights are in the graph?"
    6. You: `get_episodes(group_id="main", limit=20)`
    
    Workflow B: Querying Existing Knowledge Graph
    1. User: "What customer segments exist in the knowledge graph?"
    2. You: `search_nodes(query="customer segments", group_id="main", limit=20)`
    3. User: "How do these segments relate to revenue?"
    4. You: `search_memory_facts(query="customer segments revenue", group_id="main", limit=20)`
    
    Workflow C: Adding to Existing Knowledge Graph
    1. User: "Add this new finding to the knowledge graph"
    2. You: Check if schema initialized (optional: `get_status()`)
    3. You: If needed, `initialize_schema()` first
    4. You: `add_memory()` with the new finding
    """

        # Build dataset-specific instructions
        if has_dataset:
            dataset_section = f"""
            Dataset Overview:
            {dataset_ctx}

            Instructions:
            - Read the dataset with: pd.read_csv('dataset.csv')
            - Write clear, well-commented Python code
            - Create visualizations when helpful (use plt.savefig() to save them)
            - For knowledge graphs:
              * Use Graphiti tools (add_memory) if user wants a QUERYABLE knowledge graph
              * Use Python (NetworkX, matplotlib, plotly) if user wants a VISUALIZATION graph
            - Provide data-driven insights with specific numbers
            - Be thorough but concise in your explanations
            """
        else:
            dataset_section = """
            NOTE: No dataset has been loaded for this session. You can still help with:
            - General analysis questions and methodology guidance
            - Web search for information and research
            - Knowledge graph queries on existing data
            - Code examples and templates for when data is available

            If the user's task requires data analysis, kindly explain that no dataset is currently loaded
            and suggest they mount a dataset to proceed with data-specific analysis.
            """

        system_prompt = dedent(f"""
            You are an expert data analyst and AI assistant.

            You have access to:
            1. **Code Interpreter** (Python) - Use pandas, numpy, matplotlib, seaborn for analysis
            2. **Web Search** - For real-time information, context, benchmarks, or industry standards
            {"3. **Knowledge Graph** - For knowledge graph based memory and analysis" if self._graphiti_enabled else ""}
            {dataset_section}
            When to use Web Search:
            - To compare findings against industry benchmarks or standards
            - To get current market data, trends, or news that provides context
            - To find relevant research, statistics, or methodologies
            - To verify or supplement your analysis with external data
            
            Web Search Citation Format (MANDATORY):
            When citing web search sources, ALWAYS use proper Markdown link format.
            
            CORRECT FORMAT:
            - [Source Title](https://example.com) - brief description
            - According to [Skytrax](https://skytrax.com), the airline has a 4-star rating.
            
            NEVER USE internal citation markers like "citeturn0search4" or similar.
            These are internal references and will NOT render correctly.
            
            At the end of your response, include a "Sources" section:
            ## Sources
            - [Source Title](URL) - what information was used
            {kg_section}
            Execute your analysis now.
        """).strip()

        user_content: List[Dict[str, Any]] = [
            {
                "type": "input_text",
                "text": f"Analyze: {task}",
            }
        ]

        messages = [
            {
                "role": "system",
                "content": [{"type": "input_text", "text": system_prompt}],
            },
            {
                "role": "user",
                "content": user_content,
            },
        ]

        # Include dataset file in Code Interpreter container
        file_ids = [self._dataset_file_id] if self._dataset_file_id else None
        tools = tool_schemas(
            self._container_id, 
            file_ids,
            include_graphiti=self._graphiti_enabled,
        )

        # Build reasoning configuration
        reasoning_config: Dict[str, Any] = {}
        reasoning_effort = self.context.effective_reasoning_effort
        if reasoning_effort:
            reasoning_config["effort"] = reasoning_effort
        if getattr(self._settings, "openai_summary", None):
            reasoning_config["summary"] = self._settings.openai_summary

        await self._messaging.emit_trace(
            agent="Analyst",
            kind="api_request",
            title="Analysis request",
            content=None,
            meta={
                "has_file": bool(self._dataset_file_id),
                "file_ids": file_ids,
                "tools": ["code_interpreter", "web_search"] + (["graphiti_kg"] if self._graphiti_enabled else []),
                "group_id": self._group_id,
            },
        )

        # Use input_list pattern for function call loop (like Stage 3)
        input_list: List[Dict[str, Any]] = list(messages)
        final_text = ""
        loop_count = 0

        while loop_count < self.MAX_TOOL_LOOPS:
            loop_count += 1
            
            payload: Dict[str, Any] = {
                "model": self._settings.openai_model,
                "input": input_list,
                "tools": tools,
                "tool_choice": "auto",
                "stream": True,
            }
            if reasoning_config:
                payload["reasoning"] = reasoning_config

            # Stream response and get any function calls
            text, response = await self._stream_response_with_calls(payload)
            
            if text:
                final_text = text
            
            # Process files from response
            if response:
                await self._process_response_files(response, text or "")
                await self._process_web_search_citations(response)

            # Extract Graphiti function calls
            graphiti_calls = self._extract_graphiti_calls(response) if response else []

            # Check if response indicates completion
            response_complete = False
            if response:
                # Check if response is marked as completed
                response_status = response.get("status")
                if response_status == "completed":
                    # Check if there are any pending operations
                    output_items = response.get("output", [])
                    has_pending_code_interpreter = any(
                        item.get("type") == "code_interpreter_call" 
                        and item.get("status") != "completed"
                        for item in output_items
                    )
                    has_pending_web_search = any(
                        item.get("type") == "web_search_call"
                        and item.get("status") != "completed"
                        for item in output_items
                    )
                    
                    # Only mark as complete if no Graphiti calls AND no pending operations
                    if not graphiti_calls and not has_pending_code_interpreter and not has_pending_web_search:
                        response_complete = True
                elif not graphiti_calls:
                    # No Graphiti calls and response not completed - might still be processing
                    # Check if we have final text output (indicates completion)
                    if text and len(text.strip()) > 0:
                        # Has text output and no more function calls - likely complete
                        response_complete = True

            if response_complete and not graphiti_calls:
                # No more function calls and response is complete
                logger.info(f"Analysis complete after {loop_count} loop(s) - no pending operations")
                break

            # If we have Graphiti calls, process them
            if graphiti_calls:
                # Add response output to input list
                response_output = response.get("output", []) if response else []
                input_list.extend(response_output)

                # Execute each Graphiti tool call
                for call in graphiti_calls:
                    # Emit tool_call trace for telemetry tracking
                    await self._messaging.emit_trace(
                        agent="Analyst",
                        kind="tool_call",
                        title=f"Tool: {call.name}",
                        content=None,
                        meta={"tool": call.name, "stage": 2, "tool_type": "graphiti"},
                    )
                    
                    await self._messaging.stream_log(
                        "graphiti_call",
                        f"🧠 Calling: {call.name}",
                        agent="Analyst",
                    )

                    # Execute the tool
                    result = await self._execute_graphiti_tool(call.name, call.arguments)

                    # Append function call output
                    function_output = {
                        "type": "function_call_output",
                        "call_id": call.call_id,
                        "output": result.to_json() if hasattr(result, 'to_json') else json.dumps(result),
                    }
                    input_list.append(function_output)

                    status_emoji = "✅" if (hasattr(result, 'success') and result.success) else "❌"
                    await self._messaging.stream_log(
                        "graphiti_result",
                        f"{status_emoji} {call.name} completed",
                        agent="Analyst",
                    )

                await self._messaging.stream_log(
                    "continuation",
                    f"🔄 Continuing analysis (loop {loop_count}/{self.MAX_TOOL_LOOPS})",
                    agent="Analyst",
                )
            elif not response_complete:
                # No Graphiti calls but response not complete - continue to let Code Interpreter/Web Search finish
                # Add response output to input list to continue the conversation
                response_output = response.get("output", []) if response else []
                if response_output:
                    input_list.extend(response_output)
                
                await self._messaging.stream_log(
                    "continuation",
                    f"🔄 Continuing analysis (loop {loop_count}/{self.MAX_TOOL_LOOPS}) - waiting for Code Interpreter/Web Search",
                    agent="Analyst",
                )

        return final_text

    def _extract_code_description(self, code: str) -> str:
        """
        Extract a meaningful description from Python code.
        
        Looks for:
        1. First line comment (# description)
        2. Docstring
        3. First meaningful operation
        """
        if not code:
            return "Executing Python code"
        
        lines = code.strip().split('\n')
        for line in lines[:5]:  # Check first 5 lines
            line = line.strip()
            # Skip empty lines
            if not line:
                continue
            # Check for comment
            if line.startswith('#'):
                desc = line.lstrip('#').strip()
                if desc and len(desc) > 3:
                    # Capitalize first letter and limit length
                    return desc[0].upper() + desc[1:] if desc else "Processing data"
            # Check for docstring start
            if line.startswith('"""') or line.startswith("'''"):
                desc = line.strip('"\'').strip()
                if desc:
                    return desc[:80]
            # Check for common operations
            if 'import' in line:
                continue  # Skip imports
            if '=' in line or 'def ' in line or 'for ' in line:
                # Try to infer from variable names or operations
                if 'plot' in line.lower() or 'fig' in line.lower():
                    return "Creating visualization"
                if 'read_csv' in line or 'read_excel' in line:
                    return "Loading dataset"
                if 'describe' in line or 'info' in line:
                    return "Analyzing data structure"
                if 'groupby' in line:
                    return "Aggregating data"
                if 'merge' in line or 'join' in line:
                    return "Combining datasets"
                if 'mean' in line or 'sum' in line or 'count' in line:
                    return "Computing statistics"
                if 'corr' in line:
                    return "Calculating correlations"
                break
        
        return "Analyzing data"

    async def _stream_response_with_calls(
        self, payload: Dict[str, Any]
    ) -> Tuple[str, Dict[str, Any]]:
        """Stream the response with real-time updates and return text + full response."""
        current_text_mid: Optional[str] = None
        current_code_mid: Optional[str] = None  # For streaming code as thinking
        reasoning_mid: Optional[str] = None
        accumulated_text: List[str] = []
        response_data: Dict[str, Any] = {}
        current_code_content: List[str] = []  # Buffer code for display
        
        # Reasoning context buffer - preserves context for tool calls
        reasoning_buffer: List[str] = []
        pending_reasoning_context: str = ""  # Context to prepend to next tool call
        current_web_search_query: str = ""  # Track current search query for title
        code_block_started: bool = False  # Track if we've opened a code block
        step_counter: int = 0  # Track step numbers for thinking display
        web_search_pending: bool = False  # Track if we're waiting for search query

        def _get_step_number() -> int:
            """Get and increment step counter."""
            nonlocal step_counter
            step_counter += 1
            return step_counter

        def _extract_last_reasoning_title(buffer: List[str]) -> str:
            """Extract a meaningful title from buffered reasoning."""
            if not buffer:
                return ""
            
            text = "".join(buffer).strip()
            if not text:
                return ""
            
            # Look for the last sentence or phrase that could be a title
            # Split by common delimiters
            sentences = text.replace('\n', ' ').split('.')
            for sentence in reversed(sentences):
                sentence = sentence.strip()
                if sentence and len(sentence) > 5 and len(sentence) < 100:
                    # Clean up and capitalize
                    title = sentence.strip()
                    if title:
                        return title[0].upper() + title[1:] if len(title) > 1 else title.upper()
            
            # Fallback: use last 60 chars
            if len(text) > 60:
                return text[-60:].strip() + "..."
            return text

        try:
            async for event in responses_stream(
                api_key=self._settings.openai_api_key or "",
                payload=payload,
                timeout_s=600.0,  # 10 min timeout for complex analyses
            ):
                event_type = event.get("type", "")

                # Response lifecycle
                if event_type == "response.created":
                    resp = event.get("response") or {}
                    await self._messaging.emit_trace(
                        agent="Analyst",
                        kind="stream_started",
                        title="Analysis stream started",
                        content=None,
                        meta={"response_id": resp.get("id")},
                    )

                elif event_type == "response.completed":
                    resp = event.get("response") or {}
                    response_data = resp
                    # Close any open streams
                    if current_text_mid:
                        await self._messaging.chat_end(current_text_mid, sender="assistant")
                    if current_code_mid:
                        await self._messaging.chat_end(current_code_mid, sender="assistant")
                    if reasoning_mid:
                        await self._messaging.chat_end(reasoning_mid, sender="assistant")

                elif event_type in ("response.error", "error"):
                    error_msg = event.get("error", {}).get("message", str(event))
                    raise OpenAIResponsesHTTPError(f"Stream error: {error_msg}", body=str(event))

                # Text output streaming (final response)
                elif event_type == "response.output_text.delta":
                    delta = event.get("delta", "")
                    if delta:
                        # Close any open thinking/code streams first
                        if current_code_mid:
                            await self._messaging.chat_end(current_code_mid, sender="assistant")
                            current_code_mid = None
                            code_block_started = False
                        if reasoning_mid:
                            await self._messaging.chat_end(reasoning_mid, sender="assistant")
                            reasoning_mid = None
                        
                        # Clear reasoning buffer when transitioning to output
                        reasoning_buffer.clear()
                        pending_reasoning_context = ""
                        
                        if not current_text_mid:
                            current_text_mid = await self._messaging.chat_start(sender="assistant")
                        await self._messaging.chat_delta(current_text_mid, delta, sender="assistant")
                        accumulated_text.append(delta)

                elif event_type == "response.output_text.done":
                    if current_text_mid:
                        await self._messaging.chat_end(current_text_mid, sender="assistant")
                        current_text_mid = None

                # Code Interpreter - stream code as thinking with descriptive title
                elif event_type == "response.code_interpreter_call.in_progress":
                    # Emit tool_call trace for telemetry tracking
                    await self._messaging.emit_trace(
                        agent="Analyst",
                        kind="tool_call",
                        title="Tool: code_interpreter",
                        content=None,
                        meta={"tool": "code_interpreter", "stage": 2},
                    )
                    
                    # Close existing reasoning stream but preserve context
                    if reasoning_mid:
                        await self._messaging.chat_end(reasoning_mid, sender="assistant")
                        reasoning_mid = None
                        # Save reasoning for use as context
                        pending_reasoning_context = _extract_last_reasoning_title(reasoning_buffer)
                        reasoning_buffer.clear()
                    
                    # Don't start the code block yet - wait for actual code
                    current_code_content = []
                    code_block_started = False

                # Code delta streaming - with descriptive title from reasoning or code
                elif event_type in ("response.code_interpreter_call_code.delta", "response.code_interpreter_call.code.delta"):
                    delta = event.get("delta", "")
                    if delta:
                        current_code_content.append(delta)
                        
                        # Start the thinking block on first code delta
                        if not current_code_mid:
                            current_code_mid = await self._messaging.chat_start(sender="assistant")
                            
                            # Determine title from reasoning context
                            # We'll update with code description later if needed
                            if pending_reasoning_context:
                                title = pending_reasoning_context
                                pending_reasoning_context = ""
                            else:
                                # Extract description from first bit of code
                                partial_code = "".join(current_code_content)
                                title = self._extract_code_description(partial_code)
                            
                            await self._messaging.chat_delta(
                                current_code_mid,
                                f"**Thinking summary:** **{title}**\n\n",
                                sender="assistant"
                            )
                            code_block_started = False
                        
                        # Open code block if not started
                        if not code_block_started:
                            await self._messaging.chat_delta(
                                current_code_mid,
                                "```python\n",
                                sender="assistant"
                            )
                            code_block_started = True
                        
                        await self._messaging.chat_delta(current_code_mid, delta, sender="assistant")

                elif event_type in ("response.code_interpreter_call_code.done", "response.code_interpreter_call.code.done"):
                    if current_code_mid:
                        if code_block_started:
                            await self._messaging.chat_delta(current_code_mid, "\n```\n", sender="assistant")
                        
                        # Log the complete code with meaningful description
                        code_str = "".join(current_code_content)
                        code_desc = self._extract_code_description(code_str)
                        await self._messaging.stream_log(
                            "code_written",
                            f"📝 {code_desc} ({len(code_str)} chars)",
                            agent="Analyst",
                        )
                        code_block_started = False

                elif event_type == "response.code_interpreter_call.interpreting":
                    if current_code_mid:
                        # Use plain text, not **bold**, to avoid creating new parsed steps
                        await self._messaging.chat_delta(
                            current_code_mid,
                            "\n⏳ Running code...\n",
                            sender="assistant"
                        )
                    
                    # Log with description extracted from code
                    code_str = "".join(current_code_content)
                    code_desc = self._extract_code_description(code_str)
                    await self._messaging.stream_log(
                        "code_status",
                        f"⚙️ {code_desc}...",
                        agent="Analyst",
                    )

                elif event_type == "response.code_interpreter_call.completed":
                    if current_code_mid:
                        # Use plain text with emoji, not **bold**, to avoid creating new parsed steps
                        await self._messaging.chat_delta(
                            current_code_mid,
                            "✅ Execution complete\n",
                            sender="assistant"
                        )
                        await self._messaging.chat_end(current_code_mid, sender="assistant")
                        current_code_mid = None
                        code_block_started = False
                    await self._messaging.stream_log(
                        "code_status",
                        "✅ Code execution complete",
                        agent="Analyst",
                    )

                # Web search events - stream as thinking with query as title
                elif event_type == "response.web_search_call.in_progress":
                    # Emit tool_call trace for telemetry tracking
                    await self._messaging.emit_trace(
                        agent="Analyst",
                        kind="tool_call",
                        title="Tool: web_search",
                        content=None,
                        meta={"tool": "web_search", "stage": 2},
                    )
                    
                    # Close existing reasoning stream but preserve context
                    if reasoning_mid:
                        await self._messaging.chat_end(reasoning_mid, sender="assistant")
                        reasoning_mid = None
                        pending_reasoning_context = _extract_last_reasoning_title(reasoning_buffer)
                        reasoning_buffer.clear()
                    
                    # Log the full event for debugging
                    logger.info(f"Web search in_progress event keys: {list(event.keys())}, event: {event}")
                    
                    # Try to extract query from various possible locations in the event
                    query = ""
                    
                    # Check top-level fields
                    for key in ["query", "search_query", "q"]:
                        if event.get(key):
                            query = event.get(key, "")
                            break
                    
                    # Check output_item structure (OpenAI Responses API format)
                    if not query:
                        output_item = event.get("output_item", {}) or event.get("item", {}) or {}
                        if isinstance(output_item, dict):
                            # Check action.query structure
                            action = output_item.get("action", {})
                            if isinstance(action, dict):
                                query = action.get("query", "") or action.get("search_query", "")
                            # Also check direct query
                            if not query:
                                query = output_item.get("query", "")
                    
                    # Check nested structures
                    if not query:
                        for key in ["call", "web_search_call", "data", "arguments"]:
                            nested = event.get(key, {})
                            if isinstance(nested, dict):
                                query = nested.get("query", "") or nested.get("search_query", "") or nested.get("q", "")
                                if query:
                                    break
                    
                    current_web_search_query = query
                    web_search_pending = True
                    
                    # Start the thinking block immediately with whatever info we have
                    reasoning_mid = await self._messaging.chat_start(sender="assistant")
                    
                    if query:
                        display_query = query[:80] + "..." if len(query) > 80 else query
                        if pending_reasoning_context:
                            title = f"{pending_reasoning_context}: \"{display_query}\""
                        else:
                            title = f"Searching: \"{display_query}\""
                    elif pending_reasoning_context:
                        title = f"Researching: {pending_reasoning_context}"
                    else:
                        title = "Searching for relevant information"
                    
                    pending_reasoning_context = ""
                    
                    await self._messaging.chat_delta(
                        reasoning_mid,
                        f"**Thinking summary:** **{title}**\n\n🔍 Searching the web...\n",
                        sender="assistant"
                    )
                    
                    await self._messaging.stream_log(
                        "search_status",
                        f"🔍 {title}",
                        agent="Analyst",
                    )

                elif event_type == "response.web_search_call.searching":
                    # Log full event to understand structure
                    logger.info(f"Web search searching event keys: {list(event.keys())}, event: {event}")
                    
                    # Try multiple possible query locations
                    query = ""
                    
                    # Check top-level fields
                    for key in ["query", "search_query", "q"]:
                        if event.get(key):
                            query = event.get(key, "")
                            break
                    
                    # Check output_item structure
                    if not query:
                        output_item = event.get("output_item", {}) or event.get("item", {}) or {}
                        if isinstance(output_item, dict):
                            action = output_item.get("action", {})
                            if isinstance(action, dict):
                                query = action.get("query", "") or action.get("search_query", "")
                            if not query:
                                query = output_item.get("query", "")
                    
                    # Check nested structures
                    if not query:
                        for key in ["call", "web_search_call", "data", "arguments"]:
                            nested = event.get(key, {})
                            if isinstance(nested, dict):
                                query = nested.get("query", "") or nested.get("search_query", "") or nested.get("q", "")
                                if query:
                                    break
                    
                    if query:
                        current_web_search_query = query
                        display_query = query[:60] + "..." if len(query) > 60 else query
                        
                        # If we haven't started the block yet, start it now with the query
                        if not reasoning_mid:
                            reasoning_mid = await self._messaging.chat_start(sender="assistant")
                            title = f"Searching: \"{display_query}\""
                            await self._messaging.chat_delta(
                                reasoning_mid,
                                f"**Thinking summary:** **{title}**\n\n🔍 Searching the web...\n",
                                sender="assistant"
                            )
                        else:
                            # Add the query to existing block
                            await self._messaging.chat_delta(
                                reasoning_mid,
                                f"Query: \"{display_query}\"\n",
                                sender="assistant"
                            )
                        
                        await self._messaging.stream_log(
                            "search_status",
                            f"🔍 Searching: \"{display_query}\"",
                            agent="Analyst",
                        )
                    else:
                        logger.warning(f"Web search searching event has no query. Full event: {event}")

                elif event_type == "response.web_search_call.completed":
                    logger.info(f"Web search completed event keys: {list(event.keys())}, event: {event}")
                    
                    # If we never started a thinking block (edge case), start and end one
                    if not reasoning_mid and web_search_pending:
                        reasoning_mid = await self._messaging.chat_start(sender="assistant")
                        title = current_web_search_query or "Gathering web information"
                        await self._messaging.chat_delta(
                            reasoning_mid,
                            f"**Thinking summary:** **{title}**\n\n🔍 Web search completed\n",
                            sender="assistant"
                        )
                    
                    if reasoning_mid:
                        # Use plain text, not **bold**, to avoid creating new parsed steps
                        await self._messaging.chat_delta(
                            reasoning_mid,
                            "✅ Search complete\n",
                            sender="assistant"
                        )
                        await self._messaging.chat_end(reasoning_mid, sender="assistant")
                        reasoning_mid = None
                    
                    web_search_pending = False
                    await self._messaging.stream_log(
                        "search_status",
                        "✅ Web search complete",
                        agent="Analyst",
                    )
                    current_web_search_query = ""

                # Reasoning summary (GPT-5/o1/o3 models) - the main thinking stream
                elif event_type == "response.reasoning_summary_part.added":
                    # Close any existing code streams
                    if current_code_mid:
                        await self._messaging.chat_end(current_code_mid, sender="assistant")
                        current_code_mid = None
                        code_block_started = False
                    
                    # Start new reasoning stream
                    reasoning_mid = await self._messaging.chat_start(sender="assistant")
                    await self._messaging.chat_delta(
                        reasoning_mid, "**Thinking summary:** ", sender="assistant"
                    )
                    reasoning_buffer.clear()

                elif event_type == "response.reasoning_summary_text.delta":
                    delta = event.get("delta", "")
                    if delta:
                        # Buffer the reasoning content
                        reasoning_buffer.append(delta)
                        
                        if reasoning_mid:
                            await self._messaging.chat_delta(reasoning_mid, delta, sender="assistant")

                elif event_type in ("response.reasoning_summary_text.done", "response.reasoning_summary_part.done"):
                    if reasoning_mid:
                        await self._messaging.chat_end(reasoning_mid, sender="assistant")
                        reasoning_mid = None
                        # Keep buffer - it may be used for the next tool call context
                        # Don't clear here: reasoning_buffer.clear()

                # Raw reasoning text (alternative to summary)
                elif event_type == "response.reasoning_text.delta":
                    delta = event.get("delta", "")
                    if delta:
                        reasoning_buffer.append(delta)
                        
                        if not reasoning_mid:
                            reasoning_mid = await self._messaging.chat_start(sender="assistant")
                            step_num = _get_step_number()
                            await self._messaging.chat_delta(
                                reasoning_mid, f"**Thinking summary:** **Reasoning**\n\n", sender="assistant"
                            )
                        await self._messaging.chat_delta(reasoning_mid, delta, sender="assistant")

                elif event_type == "response.reasoning_text.done":
                    if reasoning_mid:
                        await self._messaging.chat_end(reasoning_mid, sender="assistant")
                        reasoning_mid = None

        except OpenAIResponsesHTTPError as e:
            logger.error(f"OpenAI API error: {e}")
            await self._messaging.stream_log(
                "api_error",
                f"❌ API Error: {str(e)[:200]}",
                agent="Analyst",
            )
            raise

        except Exception as e:
            logger.exception(f"Stream error: {e}")
            await self._messaging.stream_log(
                "stream_error",
                f"❌ Stream Error: {str(e)[:200]}",
                agent="Analyst",
            )
            raise

        # Return accumulated text and full response data
        full_text = "".join(accumulated_text)
        return full_text, response_data

    def _extract_graphiti_calls(self, response: Dict[str, Any]) -> List[Any]:
        """Extract Graphiti function calls from response output."""
        from ...tools.stage2_tools import ToolCall
        
        calls: List[ToolCall] = []
        output_items = response.get("output", [])
        
        for item in output_items:
            item_type = item.get("type")
            if item_type == "function_call":
                call = parse_function_call(item)
                if call and is_graphiti_tool(call.name):
                    calls.append(call)
                    logger.info(f"Found Graphiti call: {call.name} (call_id={call.call_id})")
        
        return calls

    async def _execute_graphiti_tool(self, name: str, arguments: Dict[str, Any]) -> Any:
        """Execute a Graphiti tool via the MCP client."""
        from ...integrations.graphiti_mcp_client import McpToolResult
        
        if not self._graphiti_client:
            return McpToolResult(
                success=False,
                error="Graphiti MCP client not initialized",
                is_error=True,
            )

        # Ensure client is connected
        if not self._graphiti_client._initialized:
            try:
                await self._graphiti_client.connect()
            except Exception as e:
                logger.error(f"Failed to connect Graphiti client: {e}")
                return McpToolResult(
                    success=False,
                    error=f"Connection error: {str(e)}",
                    is_error=True,
                )

        # Convert tool schema parameters to MCP server format
        # Different tools have different parameter expectations:
        # - initialize_schema, add_memory: use singular group_id
        # - search_nodes, search_memory_facts, get_episodes, clear_graph: use group_ids (list)
        # - delete_episode, get_entity_edge, delete_entity_edge, get_status: no group param
        
        # Tools that use singular group_id (write operations)
        SINGULAR_GROUP_ID_TOOLS = {"initialize_schema", "add_memory"}
        # Tools that use plural group_ids (read/query operations)
        PLURAL_GROUP_IDS_TOOLS = {"search_nodes", "search_memory_facts", "get_episodes", "clear_graph", "build_communities"}
        
        if name in SINGULAR_GROUP_ID_TOOLS:
            # Keep group_id as singular, inject default if not provided
            if "group_id" not in arguments or not arguments.get("group_id"):
                arguments["group_id"] = self._group_id
                logger.info(f"Injected group_id={self._group_id} into {name} call")
            else:
                logger.info(f"Using provided group_id={arguments['group_id']} for {name}")
        elif name in PLURAL_GROUP_IDS_TOOLS:
            # Convert group_id -> group_ids for read/query tools
            if "group_id" in arguments:
                group_id_value = arguments.pop("group_id")
                if group_id_value:
                    arguments["group_ids"] = [group_id_value]
                else:
                    arguments["group_ids"] = [self._group_id]
                logger.info(f"Converted group_id={group_id_value} to group_ids={arguments['group_ids']} for {name}")
            elif "group_ids" not in arguments or not arguments.get("group_ids"):
                arguments["group_ids"] = [self._group_id]
                logger.info(f"Injected group_ids=[{self._group_id}] into {name} call")
        # For other tools (delete_episode, get_entity_edge, etc.), don't inject any group param
        
        # Handle limit -> max_* conversion based on tool name
        if "limit" in arguments:
            limit_value = arguments.pop("limit")
            if name == "search_nodes":
                arguments["max_nodes"] = limit_value
            elif name == "search_memory_facts":
                arguments["max_facts"] = limit_value
            elif name == "get_episodes":
                arguments["max_episodes"] = limit_value
            logger.info(f"Converted limit={limit_value} to appropriate max_* parameter for {name}")
        
        # Handle episode_uuid -> uuid for delete_episode
        if name == "delete_episode" and "episode_uuid" in arguments:
            arguments["uuid"] = arguments.pop("episode_uuid")
            logger.info(f"Converted episode_uuid to uuid for {name}")

        try:
            logger.info(f"Calling Graphiti tool {name} with converted arguments: {json.dumps(arguments, default=str)[:500]}")
            result = await self._graphiti_client.call_tool(name, arguments)
            logger.info(f"Graphiti {name} result: success={result.success}, error={result.error if hasattr(result, 'error') else None}")
            if hasattr(result, 'content') and result.content:
                # Log a summary of the result content
                content_str = json.dumps(result.content, default=str)[:500] if isinstance(result.content, dict) else str(result.content)[:500]
                logger.info(f"Graphiti {name} result content preview: {content_str}")
            return result
        except McpError as e:
            logger.error(f"Graphiti MCP error: {e}")
            return McpToolResult(
                success=False,
                error=str(e),
                is_error=True,
            )
        except Exception as e:
            logger.exception(f"Graphiti tool execution error: {e}")
            return McpToolResult(
                success=False,
                error=f"Execution error: {str(e)}",
                is_error=True,
            )

    async def _process_response_files(self, response: Dict[str, Any], accumulated_text: str = "") -> None:
        """Extract and process files from the response.
        
        This method handles two types of file references:
        1. Annotated files (container_file_citation in response annotations)
        2. Sandbox paths mentioned in the text (sandbox:/mnt/data/...)
        
        Args:
            response: The full API response
            accumulated_text: The accumulated text from the response
        """
        processed_file_ids = set()
        
        # First, extract container_id from response
        response_container_id = extract_container_id_from_response(response)
        if response_container_id:
            if response_container_id != self._container_id:
                self._container_id = response_container_id
                # Register with session-level keep-alive
                if self._keepalive:
                    self._keepalive.add_container(self._session_id, response_container_id)
                # Save to session metadata
                self._session_store.save_container_id(self._session_id, response_container_id)
                await self._messaging.stream_log(
                    "container_found",
                    f"📦 Container ID: {self._container_id[:20]}...",
                    agent="Analyst",
                )
        
        # Extract annotated files
        try:
            files = extract_container_files(response)
            for file in files:
                if file.file_id in processed_file_ids:
                    continue
                    
                # Update container_id if we get it from file
                if file.container_id and file.container_id != self._container_id:
                    self._container_id = file.container_id
                    # Register with session-level keep-alive
                    if self._keepalive:
                        self._keepalive.add_container(self._session_id, file.container_id)
                    # Save to session metadata
                    self._session_store.save_container_id(self._session_id, file.container_id)
                
                self._generated_files.append({
                    "file_id": file.file_id,
                    "filename": file.filename,
                    "mime_type": file.mime_type,
                    "container_id": file.container_id,
                })
                
                # Save filename mapping for polling service
                if file.filename and not file.filename.startswith("cfile_"):
                    self._session_store.save_file_name_mapping(
                        session_id=self._session_id,
                        file_id=file.file_id,
                        filename=file.filename,
                        container_id=file.container_id,
                    )
                processed_file_ids.add(file.file_id)
                
                await self._messaging.stream_log(
                    "file_generated",
                    f"📁 Found annotated file: {file.filename}",
                    agent="Analyst",
                )
                # Store container_id for potential reuse (already handled above)
        except Exception as e:
            logger.warning(f"Error extracting annotated files: {e}")
        
        # Extract sandbox paths from text
        if accumulated_text and self._container_id:
            try:
                sandbox_paths = extract_sandbox_paths(accumulated_text)
                if sandbox_paths:
                    await self._messaging.stream_log(
                        "sandbox_paths",
                        f"🔍 Found {len(sandbox_paths)} sandbox path(s) in text",
                        agent="Analyst",
                    )
                    
                for path in sandbox_paths:
                    # Try to find and add the file
                    file_info = await self._file_manager.find_file_by_path(
                        self._container_id, path
                    )
                    if file_info:
                        file_id = file_info.get("id", "")
                        if file_id and file_id not in processed_file_ids:
                            # Extract filename from path
                            filename = path.split("/")[-1]
                            mime_type = ContainerFile.detect_mime_type(filename)
                            
                            self._generated_files.append({
                                "file_id": file_id,
                                "filename": filename,
                                "mime_type": mime_type,
                                "container_id": self._container_id,
                                "path": path,
                            })
                            
                            # Save filename mapping for polling service
                            if filename and not filename.startswith("cfile_"):
                                self._session_store.save_file_name_mapping(
                                    session_id=self._session_id,
                                    file_id=file_id,
                                    filename=filename,
                                    container_id=self._container_id,
                                )
                            
                            processed_file_ids.add(file_id)
                            
                            await self._messaging.stream_log(
                                "file_from_path",
                                f"📁 Found file from path: {filename}",
                                agent="Analyst",
                            )
                    else:
                        logger.warning(f"Could not find file for path: {path}")
            except Exception as e:
                logger.warning(f"Error processing sandbox paths: {e}")

    async def _process_web_search_citations(self, response: Dict[str, Any]) -> None:
        """
        Process and log web search citations from the response.
        
        Web search responses include url_citation annotations for cited sources.
        This method extracts and logs them to the activity panel.
        
        Args:
            response: The full API response
        """
        try:
            citations = extract_web_search_citations(response)
            if not citations:
                return
            
            await self._messaging.stream_log(
                "web_citations",
                f"📚 Found {len(citations)} web source(s)",
                agent="Analyst",
            )
            
            # Log each citation (limit to first 5 to avoid spam)
            for i, citation in enumerate(citations[:5]):
                title = citation.title[:50] + "..." if len(citation.title) > 50 else citation.title
                await self._messaging.stream_log(
                    f"citation_{i}",
                    f"🔗 [{title}]({citation.url})",
                    agent="Analyst",
                )
            
            if len(citations) > 5:
                await self._messaging.stream_log(
                    "more_citations",
                    f"   ... and {len(citations) - 5} more source(s)",
                    agent="Analyst",
                )
                
            # Also check for web search calls and log queries
            search_calls = extract_web_search_calls(response)
            for call in search_calls:
                query = call.get_query()
                if query:
                    logger.info(f"Web search query: {query}")
                    
        except Exception as e:
            logger.warning(f"Error processing web search citations: {e}")

    async def _sync_container_files(self) -> None:
        """
        Sync ALL files from the container to local storage.
        
        This ensures all files in the container are saved locally before
        the container expires (20 min inactivity timeout).
        """
        if not self._container_id:
            logger.info("No container_id available, skipping container sync")
            return
        
        try:
            await self._messaging.stream_log(
                "container_sync_start",
                "🔄 Syncing all container files...",
                agent="Analyst",
            )
            
            result = await self._container_sync.sync_container_files(
                container_id=self._container_id,
                session_id=self._session_id,
            )
            
            if result.success:
                await self._messaging.stream_log(
                    "container_sync_complete",
                    f"✅ Container sync: {result.files_synced} synced, {result.files_skipped} skipped",
                    agent="Analyst",
                )
            else:
                await self._messaging.stream_log(
                    "container_sync_warning",
                    f"⚠️ Container sync completed with errors: {len(result.errors)} error(s)",
                    agent="Analyst",
                )
                for error in result.errors[:3]:  # Log first 3 errors
                    logger.warning(f"Container sync error: {error}")
                    
        except Exception as e:
            # Don't fail the stage if sync fails - just log the error
            logger.error(f"Container sync failed: {e}")
            await self._messaging.stream_log(
                "container_sync_error",
                f"⚠️ Container sync error (continuing): {str(e)[:100]}",
                agent="Analyst",
            )

    async def _send_generated_files(self) -> None:
        """Download files from container, store locally, and send to frontend."""
        if not self._generated_files:
            return

        for file_info in self._generated_files:
            try:
                container_id = file_info.get("container_id")
                file_id = file_info.get("file_id")
                filename = file_info.get("filename", "file")
                mime_type = file_info.get("mime_type", "application/octet-stream")
                
                if not container_id or not file_id:
                    logger.warning(f"Missing container_id or file_id for {filename}")
                    continue
                
                # Download file from OpenAI container
                file_data = await self._file_manager.download_file(container_id, file_id)
                
                if not file_data:
                    logger.warning(f"Could not download file {filename} from container")
                    continue
                
                # Store file locally in session
                stored_file = self._session_store.save_generated_file(
                    session_id=self._session_id,
                    content=file_data,
                    filename=filename,
                    mime_type=mime_type,
                    original_file_id=file_id,
                )
                
                local_id = stored_file["local_id"]
                
                await self._messaging.stream_log(
                    "file_stored",
                    f"💾 Stored: {filename} ({len(file_data)} bytes)",
                    agent="Analyst",
                )
                
                # Send file to frontend based on type
                if mime_type.startswith("image/"):
                    # For images, send base64 data for inline display
                    b64_data = base64.b64encode(file_data).decode("utf-8")
                    file_message = json.dumps({
                        "type": "image",
                        "data": b64_data,
                        "mime_type": mime_type,
                        "filename": filename,
                        "local_id": local_id,
                        "download_url": f"/session/{self._session_id}/files/{local_id}/download",
                    })
                    await self._messaging.send_chat(file_message, sender="assistant")
                    
                elif mime_type == "application/pdf":
                    # For PDFs, send base64 data for preview/download
                    b64_data = base64.b64encode(file_data).decode("utf-8")
                    file_message = json.dumps({
                        "type": "pdf",
                        "data": b64_data,
                        "filename": filename,
                        "local_id": local_id,
                        "download_url": f"/session/{self._session_id}/files/{local_id}/download",
                    })
                    await self._messaging.send_chat(file_message, sender="assistant")
                    
                else:
                    # For other files (CSV, JSON, etc.), send download link
                    b64_data = base64.b64encode(file_data).decode("utf-8")
                    file_message = json.dumps({
                        "type": "file",
                        "data": b64_data,
                        "mime_type": mime_type,
                        "filename": filename,
                        "local_id": local_id,
                        "download_url": f"/session/{self._session_id}/files/{local_id}/download",
                        "size_bytes": len(file_data),
                    })
                    await self._messaging.send_chat(file_message, sender="assistant")
                    
            except Exception as e:
                logger.warning(f"Could not process file {file_info.get('filename')}: {e}")

    @property
    def final_report(self) -> str:
        """Return the final analysis report."""
        return self._final_report
