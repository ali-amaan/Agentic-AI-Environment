"""Stage 3: Human Guidance Single Agent (Stage 2 clone with approval tool)."""

from __future__ import annotations

import base64
import json
import logging
from textwrap import dedent
from typing import Any, Dict, List, Optional, Tuple, TYPE_CHECKING

from ...config import get_settings
from ...core import StageContext, StageProtocol
from ...core.data import DataService
from ...core.messaging import MessagingService
from ...core.tools import ContainerFileManager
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
    parse_function_call,
)
from ...tools.stage3_tools import (
    tool_schemas_stage3,
    is_graphiti_tool,
    format_human_guidance_proposal,
)

if TYPE_CHECKING:
    from ...sessions.store import SessionStore

logger = logging.getLogger(__name__)


class Stage3HILMulti(StageProtocol):
    """
    Single Agent with Tools + Human Guidance checkpoints.

    Mirrors Stage 2 (streaming, Code Interpreter, Web Search) and adds a
    Human Guidance function tool that pauses execution for approval/revision.
    """

    AGENT = "Analyst"
    MAX_HUMAN_RETRIES = 3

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
        logger.info(f"Stage 3 run() called with task: {task[:100]}...")

        await self._messaging.stream_log(
            "stage3_start",
            "🧭 Stage 3 Human-Guided Agent started",
            agent=self.AGENT,
        )

        if self._dataset_file_id:
            await self._messaging.stream_log(
                "dataset_ready",
                f"📊 Dataset ready (file_id: {self._dataset_file_id[:20]}...)",
                agent=self.AGENT,
            )
        else:
            await self._messaging.stream_log(
                "dataset_text_only",
                "📄 Dataset available as text context",
                agent=self.AGENT,
            )

        # Log Graphiti status
        if self._graphiti_enabled and self._graphiti_client:
            await self._messaging.stream_log(
                "graphiti_enabled",
                f"🧠 Knowledge Graph enabled (group: {self._group_id[:20]}...)",
                agent=self.AGENT,
            )
        else:
            await self._messaging.stream_log(
                "graphiti_disabled",
                "📝 Knowledge Graph disabled",
                agent=self.AGENT,
            )

        await self._messaging.emit_status(
            agent=self.AGENT,
            status="running",
            label="Analyzing with human checkpoints...",
        )

        try:
            result = await self._execute_analysis(task)
            self._final_report = result or "Analysis complete."
            
            # Sync ALL files from container before sending
            await self._sync_container_files()
            
            await self._send_generated_files()
            await self._messaging.emit_status(
                agent=self.AGENT,
                status="done",
                label="Analysis complete",
            )
        except Exception as e:
            logger.exception(f"Stage 3 error: {e}")
            await self._messaging.stream_log(
                "error",
                f"❌ Error during analysis: {str(e)[:200]}",
                agent=self.AGENT,
            )
            await self._messaging.emit_status(
                agent=self.AGENT,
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
            "stage3_complete",
            f"✅ Stage 3 complete. Generated {len(self._generated_files)} files.",
            agent=self.AGENT,
        )

    async def _execute_analysis(self, task: str) -> str:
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
    - No human approval needed - this is a setup operation
    
    STEP 2: STORING INFORMATION
    - After schema is initialized, use `add_memory()` to store insights
    - Each `add_memory` call stores one episode (insight/finding)
    - The graph automatically extracts entities and relationships from your content
    - Use descriptive names and detailed content for better search results
    - Consider using human_guidance if the operation is significant or user hasn't explicitly requested it
    
    STEP 3: QUERYING INFORMATION
    - Use `search_nodes()` to find entities (concepts, organizations, metrics, etc.)
    - Use `search_memory_facts()` to find relationships and facts between entities
    - Use `get_episodes()` to retrieve recent stored episodes
    - These are read operations - no schema needed, but data must exist from add_memory calls
    - No human approval needed - these are read operations
    
    **HUMAN-IN-THE-LOOP GUIDANCE FOR GRAPHITI:**
    - Graphiti read operations (search_nodes, search_memory_facts, get_episodes) don't require human approval - execute directly
    - Schema initialization (`initialize_schema`) doesn't require human approval - execute directly when needed
    - For add_memory operations: Consider using human_guidance tool if the operation is significant or the user hasn't explicitly requested it
    - For destructive operations (clear_graph, delete_episode, delete_entity_edge): ALWAYS use human_guidance tool first to get approval
    - When in doubt about whether to store something, use human_guidance to ask the user
    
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
    - No human approval needed - this is a setup operation
    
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
    - HUMAN GUIDANCE: Consider using human_guidance if the operation is significant or user hasn't explicitly requested it
    
    **QUERYING THE KNOWLEDGE GRAPH:**
    
    These tools let you retrieve and search information that was previously stored using `add_memory`.
    No schema initialization needed for these - they're read operations. However, data must exist from previous `add_memory` calls.
    No human approval needed - these are all read operations.
    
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
      - No human approval needed - read operation
    
    - `delete_episode`, `delete_entity_edge`: Remove incorrect information
      - Parameters: `uuid` (UUID of the episode or edge to delete)
      - REQUIRES human_guidance approval before use
      - Use sparingly and only when information is incorrect
    
    - `clear_graph`: Reset the graph (DESTRUCTIVE - only when explicitly requested)
      - Parameters: `group_ids` (list of group IDs to clear)
      - WARNING: This deletes ALL data for the specified group IDs
      - REQUIRES human_guidance approval before use
    
    **DECISION GUIDE - WHEN TO USE WHICH APPROACH:**
    
    USE GRAPHITI (Knowledge Graph Tools) WHEN:
    - User says: "create a knowledge graph", "build a KG", "store this in the graph", "save this to the knowledge graph"
    - User wants: "queryable knowledge graph", "persistent graph", "graph I can search later"
    - Goal: Store information for later querying, build a searchable knowledge base
    - Workflow: initialize_schema() → add_memory() → search_nodes() / search_memory_facts()
    - Human guidance: Consider using human_guidance for add_memory if significant or user hasn't explicitly requested
    
    USE PYTHON VISUALIZATION (Code Interpreter) WHEN:
    - User says: "visualize the relationships", "show me a graph diagram", "create a network visualization"
    - User wants: Just to see relationships visually, static diagram, one-time visualization
    - Goal: Visual representation only, no persistence or querying needed
    - Tools: NetworkX, matplotlib, plotly for creating graph visualizations
    
    **COMPLETE KNOWLEDGE GRAPH WORKFLOW EXAMPLE:**
    1. User requests: "Create a knowledge graph from this dataset"
    2. You: Call `initialize_schema(instruction="Dataset analysis of [dataset name]", group_id="main")` (no human approval needed)
    3. You: Wait for success confirmation
    4. You: Analyze dataset and identify key insights
    5. You: Consider using human_guidance if storing many insights or user hasn't explicitly requested
    6. You: Call `add_memory()` for each key insight/finding
    7. User later asks: "What customer segments exist?"
    8. You: Call `search_nodes(query="customer segments", group_id="main", limit=10)` (no human approval needed)
    9. You: Present results to user
    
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
    7. **Human Guidance**: For significant add_memory operations, consider using human_guidance if user hasn't explicitly requested
    
    **COMMON WORKFLOWS:**
    
    Workflow A: Creating a Knowledge Graph from Dataset Analysis
    1. User: "Create a knowledge graph from this dataset"
    2. You: `initialize_schema(instruction="Dataset analysis of [dataset name] focusing on [key aspects]", group_id="main")` (no approval needed)
    3. You: Analyze dataset, identify key insights
    4. You: Consider `human_guidance` if storing many insights or user hasn't explicitly requested
    5. You: `add_memory()` for each major insight/finding
    6. User: "What insights are in the graph?"
    7. You: `get_episodes(group_id="main", limit=20)` (no approval needed)
    
    Workflow B: Querying Existing Knowledge Graph
    1. User: "What customer segments exist in the knowledge graph?"
    2. You: `search_nodes(query="customer segments", group_id="main", limit=20)` (no approval needed)
    3. User: "How do these segments relate to revenue?"
    4. You: `search_memory_facts(query="customer segments revenue", group_id="main", limit=20)` (no approval needed)
    
    Workflow C: Adding to Existing Knowledge Graph
    1. User: "Add this new finding to the knowledge graph"
    2. You: Check if schema initialized (optional: `get_status()`)
    3. You: If needed, `initialize_schema()` first (no approval needed)
    4. You: Consider `human_guidance` if significant or user hasn't explicitly requested
    5. You: `add_memory()` with the new finding
    """

        # Build dataset-specific section
        if has_dataset:
            dataset_section = f"""
            Dataset Overview:
            {dataset_ctx}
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

        system_prompt = dedent(
            f"""
            You are an expert data analyst with Code Interpreter and Web Search.
            This is a HUMAN-IN-THE-LOOP stage where you MUST seek human approval at key decision points.

            You have access to:
            1. **Code Interpreter** (Python) - Use pandas, numpy, matplotlib, seaborn for analysis
            2. **Web Search** - For real-time information, context, benchmarks, or industry standards
            {"3. **Knowledge Graph** - For knowledge graph based memory and analysis" if self._graphiti_enabled else ""}
            {dataset_section}
            ═══════════════════════════════════════════════════════════════
            HUMAN GUIDANCE PROTOCOL (MANDATORY)
            ═══════════════════════════════════════════════════════════════
            
            You have a `human_guidance` tool. You MUST call it to get approval before proceeding.
            
            WHEN TO CALL human_guidance:
            ✓ ALWAYS at the start - propose your analysis approach
            ✓ Before data transformations (filtering, grouping, aggregating)
            ✓ Before creating visualizations
            ✓ Before web searches
            ✓ When multiple valid approaches exist
            ✓ When making assumptions
            
            HOW TO FORMAT human_guidance calls:
            
            1. "decision" - A clear, specific question (NOT a statement)
               GOOD: "Which filtering approach should we use?"
               BAD:  "I will filter the data"
            
            2. "options" - EXACTLY 2-4 mutually exclusive, actionable choices
               Each option MUST be:
               - Self-contained (user can pick without reading others)
               - Specific and concrete (include parameters/values)
               - Different from other options (not variations of same thing)
               
               GOOD OPTIONS FORMAT:
               - "Option A: Filter to verified reviews only, show top 10"
               - "Option B: Include all reviews, show top 20"
               - "Option C: Verified reviews with minimum 3 reviews per group"
               
               BAD OPTIONS:
               - "Do it the normal way" (vague)
               - "Use approach 1" (not self-contained)
               - "Yes" / "No" (not actionable for complex decisions)
            
            3. "recommendation" - State which option number you recommend and briefly why
               Format: "Option X because [one sentence reason]"
            
            4. "risk_level" - low/medium/high based on reversibility
               - low: easily reversible, exploratory
               - medium: affects analysis direction
               - high: hard to undo, major impact
            
            5. "notes" (optional) - Additional context or clarifying questions
            
            The user will SELECT one of your options. Their selection will be passed back to you.
            Proceed ONLY with the selected option.

            ═══════════════════════════════════════════════════════════════
            ANALYSIS INSTRUCTIONS
            ═══════════════════════════════════════════════════════════════
            - Use pandas/numpy/matplotlib/seaborn for analysis
            - Create clear visualizations with plt.savefig()
            - Provide data-driven insights with specific numbers
            
            ═══════════════════════════════════════════════════════════════
            WEB SEARCH CITATION FORMAT (MANDATORY)
            ═══════════════════════════════════════════════════════════════
            When citing web search sources, ALWAYS use proper Markdown link format.
            
            CORRECT FORMAT:
            - [Source Title](https://example.com) - brief description
            - According to [Skytrax](https://skytrax.com), the airline has a 4-star rating.
            
            NEVER USE internal citation markers like "citeturn0search4" or similar.
            These are internal references and will NOT render correctly.
            
            At the end of your response, include a "Sources" section with all citations:
            
            ## Sources
            - [Source Title 1](URL) - what information was used
            - [Source Title 2](URL) - what information was used
            {kg_section}
            """
        ).strip()

        messages = [
            {"role": "system", "content": [{"type": "input_text", "text": system_prompt}]},
            {"role": "user", "content": [{"type": "input_text", "text": f"Analyze: {task}\n\nRemember: You MUST call the human_guidance tool first to propose your analysis approach before executing any code."}]},
        ]

        file_ids = [self._dataset_file_id] if self._dataset_file_id else None
        tools = tool_schemas_stage3(
            self._container_id,
            file_ids,
            include_graphiti=self._graphiti_enabled,
        )

        payload: Dict[str, Any] = {
            "model": self._settings.openai_model,
            "input": messages,
            "tools": tools,
            "tool_choice": "auto",
            "stream": True,
        }

        reasoning_config: Dict[str, Any] = {}
        # Use per-request reasoning effort from context if available, otherwise fall back to settings
        reasoning_effort = self.context.effective_reasoning_effort
        if reasoning_effort:
            reasoning_config["effort"] = reasoning_effort
        if getattr(self._settings, "openai_summary", None):
            reasoning_config["summary"] = self._settings.openai_summary
        if reasoning_config:
            payload["reasoning"] = reasoning_config

        await self._messaging.emit_trace(
            agent=self.AGENT,
            kind="api_request",
            title="Analysis request",
            content=None,
            meta={
                "has_file": bool(self._dataset_file_id),
                "file_ids": file_ids,
                "tools": ["code_interpreter", "web_search", "human_guidance"] + (["graphiti_kg"] if self._graphiti_enabled else []),
                "group_id": self._group_id,
            },
        )

        # Keep a running input list that we'll build up
        # This follows the documented approach for function calling
        input_list: List[Dict[str, Any]] = list(messages)

        # Initial request
        text, response = await self._stream_response(payload)
        
        # Process files from initial response
        if response:
            await self._process_response_files(response, text)
            await self._process_web_search_citations(response)

        # Function call loop for human_guidance and Graphiti
        retries = 0
        final_text = text

        while response and retries < self.MAX_HUMAN_RETRIES:
            # Extract both human_guidance and Graphiti calls
            tool_calls = self._extract_function_calls(response)
            graphiti_calls = self._extract_graphiti_calls(response) if response else []
            
            # Get all output items from the response and add to input
            # This includes the function call items
            response_output = response.get("output", [])
            logger.info(f"Response has {len(response_output)} output items")
            
            # Add response output to input list (per OpenAI docs)
            input_list.extend(response_output)

            # Process Graphiti calls first (they don't require user interaction)
            if graphiti_calls:
                for call in graphiti_calls:
                    # Emit tool_call trace for telemetry tracking
                    await self._messaging.emit_trace(
                        agent=self.AGENT,
                        kind="tool_call",
                        title=f"Tool: {call.name}",
                        content=None,
                        meta={"tool": call.name, "stage": 3, "tool_type": "graphiti"},
                    )
                    
                    await self._messaging.stream_log(
                        "graphiti_call",
                        f"🧠 Calling: {call.name}",
                        agent=self.AGENT,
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
                        agent=self.AGENT,
                    )

            # Process human_guidance calls (requires user approval)
            any_rejected = False
            if not tool_calls and not graphiti_calls:
                # No function calls, we're done
                logger.info("No function calls found, analysis complete")
                break

            for call in tool_calls:
                proposal = format_human_guidance_proposal(call.arguments)
                decision_meta = call.arguments.get("decision", "")[:80]

                logger.info(f"Processing human_guidance call: call_id={call.call_id}, decision={decision_meta}")

                await self._messaging.stream_log(
                    "hil_waiting",
                    f"⏳ Seeking human guidance: {decision_meta or call.name}",
                    agent=self.AGENT,
                )

                # Request approval from user
                logger.info(f"Requesting approval with proposal_id={call.call_id}")
                approval = await self._messaging.request_approval(
                    call.call_id,
                    proposal,
                    agent=self.AGENT,
                )
                logger.info(f"Approval received: approved={approval.approved}, instructions={bool(approval.instructions)}")

                await self._messaging.stream_log(
                    "hil_response",
                    f"{'✅ Approved' if approval.approved else '❌ Rejected'}: {decision_meta or call.name}",
                    agent=self.AGENT,
                )

                # Append function call output to input list
                function_output = {
                    "type": "function_call_output",
                    "call_id": call.call_id,
                    "output": json.dumps({
                        "approved": approval.approved,
                        "instructions": approval.instructions or "",
                    }),
                }
                input_list.append(function_output)
                logger.info(f"Added function output to input list: call_id={call.call_id}")

                if not approval.approved:
                    any_rejected = True

            if any_rejected:
                retries += 1

            # Continue loop if we have Graphiti calls or human_guidance calls
            if graphiti_calls or tool_calls:
                await self._messaging.stream_log(
                    "continuation",
                    f"🔄 Continuing analysis (attempt {retries + 1}/{self.MAX_HUMAN_RETRIES + 1})",
                    agent=self.AGENT,
                )
            else:
                # No more calls, break
                break

            # Build continuation payload with the complete input list
            continuation_payload: Dict[str, Any] = {
                "model": self._settings.openai_model,
                "input": input_list,
                "tools": tools,
                "tool_choice": "auto",
                "stream": True,
            }

            if reasoning_config:
                continuation_payload["reasoning"] = reasoning_config

            logger.info(f"Sending continuation with {len(input_list)} input items")

            try:
                text_cont, response = await self._stream_response(continuation_payload, is_continuation=True)
                logger.info(f"Continuation response received, has text: {bool(text_cont)}, response_id: {response.get('id') if response else None}")
                if text_cont:
                    final_text = text_cont  # Use latest text
                
                # Process files from continuation response
                if response:
                    await self._process_response_files(response, text_cont or "")
                    await self._process_web_search_citations(response)
            except Exception as e:
                logger.exception(f"Error in continuation stream: {e}")
                await self._messaging.stream_log(
                    "continuation_error",
                    f"❌ Continuation failed: {str(e)[:100]}",
                    agent=self.AGENT,
                )
                break

        return final_text

    def _extract_code_description(self, code: str) -> str:
        """Extract a meaningful description from Python code."""
        if not code:
            return "Executing Python code"

        lines = code.strip().split("\n")
        for line in lines[:5]:
            line = line.strip()
            if not line:
                continue
            if line.startswith("#"):
                desc = line.lstrip("#").strip()
                if desc and len(desc) > 3:
                    return desc[0].upper() + desc[1:] if desc else "Processing data"
            if line.startswith('"""') or line.startswith("'''"):
                desc = line.strip("\"'").strip()
                if desc:
                    return desc[:80]
            if "import" in line:
                continue
            if "=" in line or "def " in line or "for " in line:
                if "plot" in line.lower() or "fig" in line.lower():
                    return "Creating visualization"
                if "read_csv" in line or "read_excel" in line:
                    return "Loading dataset"
                if "describe" in line or "info" in line:
                    return "Analyzing data structure"
                if "groupby" in line:
                    return "Aggregating data"
                if "merge" in line or "join" in line:
                    return "Combining datasets"
                if "mean" in line or "sum" in line or "count" in line:
                    return "Computing statistics"
                if "corr" in line:
                    return "Calculating correlations"
                break

        return "Analyzing data"

    async def _stream_response(
        self, payload: Dict[str, Any], is_continuation: bool = False
    ) -> Tuple[str, Dict[str, Any]]:
        """Stream the response and handle events."""
        current_text_mid: Optional[str] = None
        current_code_mid: Optional[str] = None
        reasoning_mid: Optional[str] = None
        accumulated_text: List[str] = []
        response_data: Dict[str, Any] = {}
        current_code_content: List[str] = []
        reasoning_buffer: List[str] = []
        pending_reasoning_context: str = ""
        current_web_search_query: str = ""
        code_block_started = False
        step_counter = 0

        def _get_step_number() -> int:
            nonlocal step_counter
            step_counter += 1
            return step_counter

        def _extract_last_reasoning_title(buffer: List[str]) -> str:
            if not buffer:
                return ""
            text = "".join(buffer).strip()
            if not text:
                return ""
            sentences = text.replace("\n", " ").split(".")
            for sentence in reversed(sentences):
                sentence = sentence.strip()
                if sentence and 5 < len(sentence) < 100:
                    return sentence[0].upper() + sentence[1:] if len(sentence) > 1 else sentence.upper()
            if len(text) > 60:
                return text[-60:].strip() + "..."
            return text

        try:
            async for event in responses_stream(
                api_key=self._settings.openai_api_key or "",
                payload=payload,
                timeout_s=600.0,
            ):
                event_type = event.get("type", "")

                if event_type == "response.created":
                    resp = event.get("response") or {}
                    await self._messaging.emit_trace(
                        agent=self.AGENT,
                        kind="stream_started",
                        title="Stream started",
                        content=None,
                        meta={"response_id": resp.get("id"), "continuation": is_continuation},
                    )

                elif event_type == "response.completed":
                    resp = event.get("response") or {}
                    response_data = resp
                    logger.info(f"Response completed: id={resp.get('id')}, status={resp.get('status')}, output_count={len(resp.get('output', []))}")
                    if current_text_mid:
                        await self._messaging.chat_end(current_text_mid, sender="assistant")
                    if current_code_mid:
                        await self._messaging.chat_end(current_code_mid, sender="assistant")
                    if reasoning_mid:
                        await self._messaging.chat_end(reasoning_mid, sender="assistant")

                elif event_type in ("response.error", "error"):
                    error_msg = event.get("error", {}).get("message", str(event))
                    raise OpenAIResponsesHTTPError(f"Stream error: {error_msg}", body=str(event))

                elif event_type == "response.output_text.delta":
                    delta = event.get("delta", "")
                    if delta:
                        if current_code_mid:
                            await self._messaging.chat_end(current_code_mid, sender="assistant")
                            current_code_mid = None
                            code_block_started = False
                        if reasoning_mid:
                            await self._messaging.chat_end(reasoning_mid, sender="assistant")
                            reasoning_mid = None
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

                elif event_type == "response.code_interpreter_call.in_progress":
                    # Emit tool_call trace for telemetry tracking
                    await self._messaging.emit_trace(
                        agent=self.AGENT,
                        kind="tool_call",
                        title="Tool: code_interpreter",
                        content=None,
                        meta={"tool": "code_interpreter", "stage": 3},
                    )
                    
                    if reasoning_mid:
                        await self._messaging.chat_end(reasoning_mid, sender="assistant")
                        reasoning_mid = None
                        pending_reasoning_context = _extract_last_reasoning_title(reasoning_buffer)
                        reasoning_buffer.clear()
                    current_code_content = []
                    code_block_started = False

                elif event_type in (
                    "response.code_interpreter_call_code.delta",
                    "response.code_interpreter_call.code.delta",
                ):
                    delta = event.get("delta", "")
                    if delta:
                        current_code_content.append(delta)
                        if not current_code_mid:
                            current_code_mid = await self._messaging.chat_start(sender="assistant")
                            title = pending_reasoning_context or self._extract_code_description(
                                "".join(current_code_content)
                            )
                            pending_reasoning_context = ""
                            await self._messaging.chat_delta(
                                current_code_mid,
                                f"**Thinking summary:** **{title}**\n\n",
                                sender="assistant",
                            )
                            code_block_started = False
                        if not code_block_started:
                            await self._messaging.chat_delta(
                                current_code_mid, "```python\n", sender="assistant"
                            )
                            code_block_started = True
                        await self._messaging.chat_delta(current_code_mid, delta, sender="assistant")

                elif event_type in (
                    "response.code_interpreter_call_code.done",
                    "response.code_interpreter_call.code.done",
                ):
                    if current_code_mid:
                        if code_block_started:
                            await self._messaging.chat_delta(
                                current_code_mid, "\n```\n", sender="assistant"
                            )
                        code_str = "".join(current_code_content)
                        code_desc = self._extract_code_description(code_str)
                        await self._messaging.stream_log(
                            "code_written",
                            f"📝 {code_desc} ({len(code_str)} chars)",
                            agent=self.AGENT,
                        )
                        code_block_started = False

                elif event_type == "response.code_interpreter_call.interpreting":
                    if current_code_mid:
                        await self._messaging.chat_delta(
                            current_code_mid, "\n⏳ Running code...\n", sender="assistant"
                        )
                    code_str = "".join(current_code_content)
                    code_desc = self._extract_code_description(code_str)
                    await self._messaging.stream_log(
                        "code_status",
                        f"⚙️ {code_desc}...",
                        agent=self.AGENT,
                    )

                elif event_type == "response.code_interpreter_call.completed":
                    if current_code_mid:
                        await self._messaging.chat_delta(
                            current_code_mid, "✅ Execution complete\n", sender="assistant"
                        )
                        await self._messaging.chat_end(current_code_mid, sender="assistant")
                        current_code_mid = None
                        code_block_started = False
                    await self._messaging.stream_log(
                        "code_status",
                        "✅ Code execution complete",
                        agent=self.AGENT,
                    )

                elif event_type == "response.web_search_call.in_progress":
                    # Emit tool_call trace for telemetry tracking
                    await self._messaging.emit_trace(
                        agent=self.AGENT,
                        kind="tool_call",
                        title="Tool: web_search",
                        content=None,
                        meta={"tool": "web_search", "stage": 3},
                    )
                    
                    if reasoning_mid:
                        await self._messaging.chat_end(reasoning_mid, sender="assistant")
                        reasoning_mid = None
                        pending_reasoning_context = _extract_last_reasoning_title(reasoning_buffer)
                        reasoning_buffer.clear()
                    query = ""
                    for key in ["query", "search_query", "q"]:
                        if event.get(key):
                            query = event.get(key, "")
                            break
                    current_web_search_query = query or current_web_search_query

                elif event_type == "response.web_search_call.completed":
                    await self._messaging.stream_log(
                        "web_search",
                        f"🌐 Web search completed: {current_web_search_query[:80]}",
                        agent=self.AGENT,
                    )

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

                # Raw reasoning text (alternative to summary)
                elif event_type == "response.reasoning_text.delta":
                    delta = event.get("delta", "")
                    if delta:
                        reasoning_buffer.append(delta)
                        
                        if not reasoning_mid:
                            reasoning_mid = await self._messaging.chat_start(sender="assistant")
                            step_num = _get_step_number()
                            await self._messaging.chat_delta(
                                reasoning_mid, f"**Thinking step {step_num}:** ", sender="assistant"
                            )
                        await self._messaging.chat_delta(reasoning_mid, delta, sender="assistant")

                elif event_type == "response.reasoning_text.done":
                    if reasoning_mid:
                        await self._messaging.chat_end(reasoning_mid, sender="assistant")
                        reasoning_mid = None

                # Handle function call arguments done event (for detecting human_guidance calls)
                elif event_type == "response.function_call_arguments.done":
                    func_name = event.get("name", "")
                    if func_name == "human_guidance":
                        # Close any existing streams
                        if reasoning_mid:
                            await self._messaging.chat_end(reasoning_mid, sender="assistant")
                            reasoning_mid = None
                        if current_code_mid:
                            await self._messaging.chat_end(current_code_mid, sender="assistant")
                            current_code_mid = None
                            code_block_started = False
                        
                        # Parse the function arguments to show what's being asked
                        try:
                            args_str = event.get("arguments", "{}")
                            args = json.loads(args_str) if isinstance(args_str, str) else args_str
                            decision = args.get("decision", "Requesting guidance")
                            risk_level = args.get("risk_level", "medium")
                            
                            # Create a compact thinking block for human guidance
                            hil_mid = await self._messaging.chat_start(sender="assistant")
                            
                            # Risk emoji
                            risk_emoji = "🟢" if risk_level == "low" else "🟡" if risk_level == "medium" else "🔴"
                            
                            # Build concise thinking content
                            hil_content = f"🤔 **Seeking Guidance:** {decision}\n\n"
                            hil_content += f"{risk_emoji} Risk: {risk_level.capitalize()} • *Please review the approval card below*"
                            
                            await self._messaging.chat_delta(hil_mid, hil_content, sender="assistant")
                            await self._messaging.chat_end(hil_mid, sender="assistant")
                            
                        except Exception as e:
                            logger.warning(f"Error parsing human_guidance arguments: {e}")
                        
                        await self._messaging.stream_log(
                            "function_call",
                            f"🛑 Human guidance requested",
                            agent=self.AGENT,
                        )

        except Exception as e:
            await self._messaging.stream_log(
                "stream_error",
                f"❌ Stream Error: {str(e)[:200]}",
                agent=self.AGENT,
            )
            raise

        return "".join(accumulated_text), response_data

    def _extract_function_calls(self, response: Dict[str, Any]) -> List[Any]:
        """Extract human_guidance function calls from response."""
        from ...tools.stage2_tools import ToolCall
        
        calls: List[ToolCall] = []
        output_items = response.get("output", [])
        logger.info(f"Extracting function calls from response with {len(output_items)} output items")
        for item in output_items:
            item_type = item.get("type")
            logger.info(f"Output item type: {item_type}")
            if item_type == "function_call":
                call = parse_function_call(item)
                logger.info(f"Parsed function call: name={call.name if call else None}, call_id={call.call_id if call else None}")
                if call and call.name == "human_guidance":
                    calls.append(call)
        logger.info(f"Found {len(calls)} human_guidance calls")
        return calls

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

    async def _process_response_files(
        self, response: Dict[str, Any], accumulated_text: str = ""
    ) -> None:
        """Extract and process files from the response."""
        processed_file_ids: set = set()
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
                    agent=self.AGENT,
                )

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
                    agent=self.AGENT,
                )
        except Exception as e:
            logger.warning(f"Error extracting annotated files: {e}")

        if accumulated_text and self._container_id:
            try:
                sandbox_paths = extract_sandbox_paths(accumulated_text)
                if sandbox_paths:
                    await self._messaging.stream_log(
                        "sandbox_paths",
                        f"🔍 Found {len(sandbox_paths)} sandbox path(s) in text",
                        agent=self.AGENT,
                    )
                for path in sandbox_paths:
                    file_info = await self._file_manager.find_file_by_path(
                        self._container_id, path
                    )
                    if file_info:
                        file_id = file_info.get("id", "")
                        if file_id and file_id not in processed_file_ids:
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
                                agent=self.AGENT,
                            )
                    else:
                        logger.warning(f"Could not find file for path: {path}")
            except Exception as e:
                logger.warning(f"Error processing sandbox paths: {e}")

    async def _process_web_search_citations(self, response: Dict[str, Any]) -> None:
        """Process and log web search citations from the response."""
        try:
            citations = extract_web_search_citations(response)
            if not citations:
                return
            await self._messaging.stream_log(
                "web_citations",
                f"📚 Found {len(citations)} web source(s)",
                agent=self.AGENT,
            )
            for i, citation in enumerate(citations[:5]):
                title = (
                    citation.title[:50] + "..."
                    if len(citation.title) > 50
                    else citation.title
                )
                await self._messaging.stream_log(
                    f"citation_{i}",
                    f"🔗 [{title}]({citation.url})",
                    agent=self.AGENT,
                )
            if len(citations) > 5:
                await self._messaging.stream_log(
                    "more_citations",
                    f"... and {len(citations) - 5} more source(s)",
                    agent=self.AGENT,
                )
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
                agent=self.AGENT,
            )
            
            result = await self._container_sync.sync_container_files(
                container_id=self._container_id,
                session_id=self._session_id,
            )
            
            if result.success:
                await self._messaging.stream_log(
                    "container_sync_complete",
                    f"✅ Container sync: {result.files_synced} synced, {result.files_skipped} skipped",
                    agent=self.AGENT,
                )
            else:
                await self._messaging.stream_log(
                    "container_sync_warning",
                    f"⚠️ Container sync completed with errors: {len(result.errors)} error(s)",
                    agent=self.AGENT,
                )
                for error in result.errors[:3]:  # Log first 3 errors
                    logger.warning(f"Container sync error: {error}")
                    
        except Exception as e:
            # Don't fail the stage if sync fails - just log the error
            logger.error(f"Container sync failed: {e}")
            await self._messaging.stream_log(
                "container_sync_error",
                f"⚠️ Container sync error (continuing): {str(e)[:100]}",
                agent=self.AGENT,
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
                    agent=self.AGENT,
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
