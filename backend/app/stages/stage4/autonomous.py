"""Stage 4: Autonomous Multi-Agent System using OpenAI Agents SDK.

This stage implements a fully autonomous multi-agent system where:
- A Manager agent orchestrates specialized team members via agents-as-tools
- Manager calls specialist agents as tools (not handoffs)
- Manager maintains conversation ownership throughout
- Parallel tool calls enable concurrent agent execution
- All progress streams to the frontend as a group chat
"""

from __future__ import annotations

import asyncio
import base64
import json
import logging
import time
from typing import TYPE_CHECKING, Any, Callable, Dict, List, Optional, Set

import httpx
from agents import Agent, Runner, function_tool
from agents.tool import WebSearchTool, CodeInterpreterTool, ImageGenerationTool
from agents.run import RunConfig
from agents.items import ItemHelpers, ResponseCodeInterpreterToolCall
from agents.model_settings import ModelSettings
from openai.types.responses import ResponseTextDeltaEvent
from openai.types.responses.tool_param import CodeInterpreter, ImageGeneration
from openai.types.shared import Reasoning

from ...config import get_settings
from ...core import StageContext, StageProtocol
from ...core.messaging import MessagingService
from ...core.tools import ContainerFileManager
from ...core.container_sync import ContainerFileSyncService
from ...core.container_keepalive import get_global_keepalive
from ...tools.stage2_tools import (
    extract_sandbox_paths,
    ContainerFile,
    extract_web_search_citations,
    extract_web_search_calls,
    WebSearchCitation,
)
from .team_pool import (
    AgentDefinition,
    AgentTool,
    get_agent_by_id,
    get_agents_by_ids,
    get_default_team_ids,
)

if TYPE_CHECKING:
    from ...sessions.store import SessionStore

logger = logging.getLogger(__name__)


class Stage4Autonomous(StageProtocol):
    """
    Autonomous Multi-Agent System - Sheridan Level 8-10.
    
    Uses OpenAI Agents SDK with agents-as-tools pattern:
    - Manager orchestrates by calling specialist agents as tools
    - Parallel tool calls for concurrent agent execution
    - Streaming responses and events
    - Tool usage (WebSearch, CodeInterpreter, ImageGeneration)
    """

    MAX_TURNS = 25  # Maximum conversation turns to prevent runaway loops

    def __init__(self, context: StageContext) -> None:
        """Initialize Stage 4 with the execution context."""
        super().__init__(context)
        self._final_report: str = ""
        self._settings = get_settings()
        self._messaging = MessagingService(
            manager=context.manager,
            session_id=context.session_id,
            stage=context.stage,
            run_id=context.run_id,
            traces_enabled=context.traces_enabled,
        )
        self._session_store: "SessionStore" = context.session_store
        self._session_id = context.session_id
        self._current_agent_name: str = "Manager"
        self._current_specialist: Optional[str] = None  # Track which specialist is running
        self._agents: Dict[str, Agent] = {}
        self._agent_tools: Dict[str, Any] = {}  # Agent tools by name
        self._nested_thinking_sessions: Dict[str, str] = {}  # Track thinking session IDs for nested agents
        
        # File handling infrastructure (same as Stage 2/3)
        self._file_manager = ContainerFileManager(self._settings.openai_api_key or "")
        self._container_id: Optional[str] = None
        self._dataset_file_id: Optional[str] = context.openai_file_id
        self._generated_files: List[Dict[str, Any]] = []
        self._sandbox_to_local_paths: Dict[str, str] = {}  # Map sandbox paths to local paths
        self._was_streamed: bool = False  # Track if result was streamed
        
        # Track all container IDs from nested agents for file syncing
        self._all_container_ids: Set[str] = set()  # All containers used in this run
        self._synced_container_ids: Set[str] = set()
        
        # Initialize container keep-alive service
        self._keepalive = None
        if self._settings.openai_api_key:
            self._keepalive = get_global_keepalive(self._settings.openai_api_key)  # Containers already synced
        
        # Track processed web search citations to avoid duplicates
        self._processed_citation_urls: Set[str] = set()
        self._citation_summary_logged: bool = False  # Track if we've logged the summary
        
        # Initialize container file sync service
        self._container_sync = ContainerFileSyncService(
            api_key=self._settings.openai_api_key or "",
            session_store=self._session_store,
        )
        
    async def run(self, task: str) -> None:
        """
        Execute the multi-agent workflow for the given task.
        
        Args:
            task: The user's analysis task or query
        """
        logger.info(f"Stage 4 run() called with task: {task[:100]}...")

        await self._messaging.stream_log(
            "stage4_start",
            "🚀 Stage 4 (Autonomous Multi-Agent) starting...",
            agent="Manager",
        )

        # Load team selection from session store
        team_ids = self._load_team_selection()
        if not team_ids:
            team_ids = get_default_team_ids()
            
        team_definitions = get_agents_by_ids(team_ids)
        
        if not team_definitions:
            await self._messaging.send_chat(
                "No team members selected. Please select team members from the Team panel.",
                sender="system",
            )
            self._final_report = "No team members selected."
            return

        await self._messaging.stream_log(
            "team_loaded",
            f"👥 Team assembled: {', '.join(d.display_name for d in team_definitions)}",
            agent="Manager",
        )

        # Build the dataset context
        dataset_context = self._build_dataset_context()

        try:
            # Create agents from team definitions using agents-as-tools pattern
            manager_agent = self._build_agents_as_tools(team_definitions, dataset_context)
            
            if not manager_agent:
                await self._messaging.send_chat(
                    "No agents could be created. Please check the team configuration.",
                    sender="system",
                )
                self._final_report = "Failed to create agents."
                return
            
            await self._messaging.emit_status(
                agent="Manager",
                status="running",
                label="Multi-agent analysis in progress...",
            )

            # Run the multi-agent workflow with streaming
            result, was_streamed = await self._execute_workflow(manager_agent, task)
            self._was_streamed = was_streamed
            
            self._final_report = result or "Analysis complete."
            logger.info(f"Stage 4 workflow complete. Output length: {len(result) if result else 0}, was_streamed: {was_streamed}")
            
            # Sync ALL files from container before sending
            # This will also help us get container_id if we don't have it yet
            await self._sync_container_files()
            
            # If we still don't have container_id but have generated files, try to get it from files
            if not self._container_id and self._generated_files:
                for file_info in self._generated_files:
                    container_id = file_info.get("container_id")
                    if container_id:
                        self._register_container(container_id)
                        break
            
            # Now try to extract sandbox files again if we have container_id
            if self._container_id and result:
                final_text = result or self._final_report or ""
                if final_text:
                    logger.info("Re-extracting sandbox files with container_id")
                    await self._extract_sandbox_files(final_text)
            
            # Send any generated files to frontend
            await self._send_generated_files()
            
            # Build sandbox path to local path mapping
            await self._build_path_mapping()
            
            # Replace sandbox paths in final report with local paths
            was_updated = self._replace_sandbox_paths_in_report()
            
            # Only send message if it wasn't already streamed
            # If it was streamed, paths were already updated in _final_report but we don't send duplicate
            if result and result.strip() and not was_streamed:
                logger.info("Result not streamed, sending as complete message with updated paths")
                await self._messaging.send_chat(
                    content=self._final_report,
                    sender="Manager",
                )
            elif was_streamed:
                # Message was already sent via streaming - paths updated in _final_report but don't send duplicate
                if was_updated:
                    logger.info("Report paths updated after streaming - paths replaced in final_report, not sending duplicate")
                else:
                    logger.info("Result was streamed, skipping duplicate send")
            
            await self._messaging.emit_status(
                agent="Manager",
                status="done",
                label="Analysis complete",
            )

        except Exception as e:
            logger.exception(f"Stage 4 error: {e}")
            await self._messaging.stream_log(
                "error",
                f"❌ Error during analysis: {str(e)[:200]}",
                agent="Manager",
            )
            await self._messaging.emit_status(
                agent="Manager",
                status="error",
                label="Analysis failed",
            )
            self._final_report = f"Error: {str(e)}"
        finally:
            # Clean up container sync service
            if self._container_sync:
                try:
                    await self._container_sync.close()
                except Exception as e:
                    logger.warning(f"Error closing container sync service: {e}")

        await self._messaging.stream_log(
            "stage4_complete",
            f"✅ Stage 4 complete. Generated {len(self._generated_files)} files.",
            agent="Manager",
        )

    def _load_team_selection(self) -> List[str]:
        """Load the team selection from the session store."""
        try:
            selection = self._session_store.load_team_selection(self._session_id)
            if selection and "selected_agent_ids" in selection:
                return selection["selected_agent_ids"]
        except Exception as e:
            logger.warning(f"Could not load team selection: {e}")
        return []

    def _build_dataset_context(self) -> str:
        """Build context string about the available dataset with explicit access instructions and file ID."""
        if not self.context.dataset_text:
            return "No dataset is currently loaded."
        
        # Truncate large datasets for context
        dataset_preview = self.context.dataset_text[:2000]
        if len(self.context.dataset_text) > 2000:
            dataset_preview += "\n... (truncated, full dataset available via code interpreter)"
        
        # Build explicit dataset access instructions with file ID
        if self.context.openai_file_id:
            access_instructions = f"""
The dataset file is already loaded in the Code Interpreter container.
**OpenAI File ID: {self.context.openai_file_id}**

Specialists can access it directly using pandas - the file is attached to their Code Interpreter tool.
They should use: df = pd.read_csv('path/to/file') or check the container workspace for available files.
The file_id {self.context.openai_file_id} is already configured in their Code Interpreter container.
"""
        else:
            access_instructions = """
The dataset is available as text context. Specialists should use Code Interpreter to load and analyze it.
They may need to save the text to a file first, then read it with pandas.
"""
        
        return f"""
DATASET AVAILABLE:
The user has loaded a dataset for analysis. Here's a preview:

{dataset_preview}

DATASET ACCESS INFORMATION:
{access_instructions}

When delegating data analysis tasks to specialists, you MUST explicitly tell them:
- The dataset is available in their Code Interpreter container
- They should use pandas (pd.read_csv, pd.read_excel, etc.) to load and analyze it
- The file is already attached to their Code Interpreter tool, so they don't need to upload it
{f"- **IMPORTANT: The OpenAI File ID is {self.context.openai_file_id} - include this in your delegation message**" if self.context.openai_file_id else ""}
"""

    def _build_agents_as_tools(
        self, 
        team_definitions: List[AgentDefinition],
        dataset_context: str,
    ) -> Optional[Agent]:
        """
        Build Agent instances using agents-as-tools pattern.
        
        Creates specialist agents with their tools, converts them to tools,
        then creates manager with those agent tools.
        
        Returns the manager agent (or first agent if no manager).
        """
        specialist_agents: Dict[str, Agent] = {}
        agent_tools: List[Any] = []
        
        # First pass: create all specialist (non-manager) agents
        for defn in team_definitions:
            if defn.id == "manager":
                continue
                
            tools = self._get_tools_for_agent(defn)
            
            agent = Agent(
                name=defn.display_name,
                instructions=f"""{defn.instructions}

{dataset_context}

IMPORTANT: You are being invoked as a specialist tool by the Manager. 
Complete your assigned task thoroughly and return a clear, structured response.
Your output will be used by the Manager to synthesize the final answer.""",
                tools=tools,
                model="gpt-5",
            )
            specialist_agents[defn.id] = agent
            self._agents[defn.id] = agent
            
            # Create stream handler using factory to properly capture specialist values
            # (Avoids Python closure bug where all handlers would use last loop value)
            def create_stream_handler(spec_name: str, spec_id: str):
                """Factory to create stream handler with captured specialist values."""
                session_id = f"nested-thinking-{spec_id}"
                
                async def handle_nested_stream(event: Any) -> None:
                    """
                    Handle streaming events from nested agent execution.
                    Forwards reasoning, tool calls, and other events to frontend in real-time.
                    """
                    try:
                        # Extract event data - event structure varies, try multiple access patterns
                        stream_event = None
                        
                        # Try accessing as object attribute
                        if hasattr(event, "event"):
                            stream_event = event.event
                        # Try accessing as dict key
                        elif isinstance(event, dict):
                            stream_event = event.get("event")
                        # Event might be the stream event itself
                        elif hasattr(event, "type"):
                            stream_event = event
                        
                        if not stream_event:
                            return
                        
                        # Get event type
                        event_type = None
                        if hasattr(stream_event, "type"):
                            event_type = stream_event.type
                        elif isinstance(stream_event, dict):
                            event_type = stream_event.get("type")
                        
                        if not event_type:
                            return
                        
                        # Handle reasoning/thinking events from nested agent
                        if event_type == "run_item_stream_event":
                            item = None
                            if hasattr(stream_event, "item"):
                                item = stream_event.item
                            elif isinstance(stream_event, dict):
                                item = stream_event.get("item")
                            
                            if not item:
                                return
                            
                            item_type = None
                            event_name = None
                            if hasattr(item, "type"):
                                item_type = item.type
                            elif isinstance(item, dict):
                                item_type = item.get("type")
                            
                            if hasattr(stream_event, "name"):
                                event_name = stream_event.name
                            elif isinstance(stream_event, dict):
                                event_name = stream_event.get("name")
                            
                            # Forward reasoning items to thinking UI (incremental)
                            if event_name == "reasoning_item_created" or item_type == "reasoning_item":
                                reasoning_content = self._extract_reasoning_content(item)
                                if reasoning_content:
                                    # Send reasoning content incrementally to thinking UI
                                    await self._messaging.emit_trace(
                                        agent=spec_name,
                                        kind="thinking",
                                        title=f"{spec_name} reasoning",
                                        content=reasoning_content,
                                        meta={
                                            "stage": 4,
                                            "agent": spec_name,
                                            "is_reasoning": True,
                                            "is_nested_agent": True,
                                            "session_id": session_id,
                                        },
                                    )
                            
                            # Forward tool calls from nested agent
                            elif event_name == "tool_called" or item_type == "tool_call_item":
                                raw = None
                                if hasattr(item, "raw_item"):
                                    raw = item.raw_item
                                elif isinstance(item, dict):
                                    raw = item.get("raw_item")
                                
                                # Extract tool name using same pattern as main handler
                                tool_name = (
                                    getattr(raw, "name", None)
                                    or (raw.get("name") if isinstance(raw, dict) else None)
                                    or getattr(raw, "type", None)
                                    or (raw.get("type") if isinstance(raw, dict) else None)
                                    or getattr(item, "name", None)
                                    or "unknown_tool"
                                )
                                
                                # Clean up tool names for hosted tools (e.g., "code_interpreter_call" -> "code_interpreter")
                                tool_name = self._normalize_tool_name(str(tool_name))
                                
                                await self._messaging.stream_log(
                                    "tool_call",
                                    f"🔧 {spec_name} calling: {tool_name}",
                                    agent=spec_name,
                                )
                                
                                # Extract full raw content for debugging/display
                                tool_call_content = None
                                raw_dump = None
                                
                                try:
                                    # Try to get full raw dump for code_interpreter and other tools
                                    if hasattr(raw, "model_dump"):
                                        raw_dump = raw.model_dump()
                                    elif hasattr(raw, "__dict__"):
                                        raw_dump = {k: v for k, v in raw.__dict__.items() if not k.startswith("_")}
                                    elif isinstance(raw, dict):
                                        raw_dump = raw
                                    
                                    if raw_dump:
                                        # Extract and track container_id if present
                                        container_id = raw_dump.get("container_id")
                                        if container_id:
                                            self._track_container_id(container_id)
                                            # Emit to frontend for visibility (first capture only)
                                            if container_id == self._container_id:
                                                await self._messaging.stream_log(
                                                    "container_found",
                                                    f"📦 Container: {container_id}",
                                                    agent=spec_name,
                                                )
                                        
                                        # Format the full raw content
                                        tool_call_content = json.dumps(raw_dump, indent=2, default=str)
                                except Exception as e:
                                    logger.debug(f"Error dumping raw tool call: {e}")
                                
                                # Fallback to arguments if no raw dump
                                if not tool_call_content:
                                    tool_args = None
                                    if raw:
                                        if isinstance(raw, dict):
                                            tool_args = raw.get("arguments") or raw.get("input") or raw
                                        elif hasattr(raw, "arguments"):
                                            tool_args = raw.arguments
                                    
                                    if tool_args:
                                        try:
                                            if isinstance(tool_args, str):
                                                tool_call_content = tool_args
                                            elif isinstance(tool_args, dict):
                                                tool_call_content = json.dumps(tool_args, indent=2)
                                            else:
                                                tool_call_content = str(tool_args)
                                        except Exception:
                                            tool_call_content = str(tool_args)
                                
                                await self._messaging.emit_trace(
                                    agent=spec_name,
                                    kind="tool_call",
                                    title=f"Tool: {tool_name}",
                                    content=tool_call_content,
                                    meta={
                                        "tool": tool_name,
                                        "stage": 4,
                                        "agent": spec_name,
                                        "is_nested_agent": True,
                                    },
                                )
                            
                            # Forward tool results from nested agent
                            elif event_name == "tool_output" or item_type == "tool_call_output_item":
                                raw = None
                                if hasattr(item, "raw_item"):
                                    raw = item.raw_item
                                elif isinstance(item, dict):
                                    raw = item.get("raw_item")
                                
                                # Extract tool name using same pattern as main handler
                                tool_name = (
                                    getattr(raw, "name", None)
                                    or (raw.get("name") if isinstance(raw, dict) else None)
                                    or getattr(raw, "type", None)
                                    or (raw.get("type") if isinstance(raw, dict) else None)
                                    or getattr(item, "name", None)
                                    or "Tool"
                                )
                                
                                # Clean up tool names for hosted tools
                                tool_name = self._normalize_tool_name(str(tool_name))
                                
                                # Process image generation results from nested agents
                                # Set current agent name temporarily for proper processing
                                original_agent_name = self._current_agent_name
                                try:
                                    self._current_agent_name = spec_name
                                    await self._process_tool_output(raw)
                                finally:
                                    self._current_agent_name = original_agent_name
                                
                                # Try to get full raw output for debugging/display
                                output_content = None
                                try:
                                    raw_dump = None
                                    if hasattr(raw, "model_dump"):
                                        raw_dump = raw.model_dump()
                                    elif hasattr(raw, "__dict__"):
                                        raw_dump = {k: v for k, v in raw.__dict__.items() if not k.startswith("_")}
                                    elif isinstance(raw, dict):
                                        raw_dump = raw
                                    
                                    if raw_dump:
                                        # Extract and track container_id if present
                                        container_id = raw_dump.get("container_id")
                                        if container_id:
                                            self._track_container_id(container_id)
                                        
                                        output_content = json.dumps(raw_dump, indent=2, default=str)
                                except Exception as e:
                                    logger.debug(f"Error dumping raw tool result: {e}")
                                
                                # Fallback to standard extraction
                                if not output_content:
                                    output_content = self._extract_tool_output_content(item, raw)
                                
                                await self._messaging.stream_log(
                                    "tool_result",
                                    f"✅ {spec_name} tool completed: {tool_name}",
                                    agent=spec_name,
                                )
                                
                                await self._messaging.emit_trace(
                                    agent=spec_name,
                                    kind="tool_result",
                                    title=f"{tool_name} output",
                                    content=output_content,
                                    meta={
                                        "tool": tool_name,
                                        "stage": 4,
                                        "agent": spec_name,
                                        "is_nested_agent": True,
                                    },
                                )
                        
                        # Handle raw response events (text streaming from nested agent)
                        elif event_type == "raw_response_event":
                            data = None
                            if hasattr(stream_event, "data"):
                                data = stream_event.data
                            elif isinstance(stream_event, dict):
                                data = stream_event.get("data")
                            
                            if data:
                                data_type_name = type(data).__name__
                                
                                # Check for ResponseOutputItemDoneEvent - this contains the final image generation result!
                                if "OutputItemDone" in data_type_name or "output_item.done" in str(data_type_name).lower():
                                    item = None
                                    if hasattr(data, "item"):
                                        item = data.item
                                    elif isinstance(data, dict):
                                        item = data.get("item")
                                    
                                    if item:
                                        item_type_name = type(item).__name__
                                        
                                        # Check if this is ImageGenerationCall with result
                                        if "ImageGeneration" in item_type_name:
                                            result_val = None
                                            if hasattr(item, "result"):
                                                result_val = getattr(item, "result", None)
                                            elif hasattr(item, "model_dump"):
                                                try:
                                                    item_dict = item.model_dump()
                                                    result_val = item_dict.get("result")
                                                except Exception:
                                                    pass
                                            
                                            if result_val and isinstance(result_val, str) and len(result_val) > 100:
                                                # Process the image generation result
                                                original_agent_name = self._current_agent_name
                                                try:
                                                    self._current_agent_name = spec_name
                                                    # Create a dict-like object with the result for processing
                                                    result_obj = {
                                                        "type": "image_generation_call",
                                                        "result": result_val,
                                                        "id": getattr(item, "id", None) or (item.model_dump().get("id") if hasattr(item, "model_dump") else None)
                                                    }
                                                    await self._process_image_generation_output(result_obj)
                                                    logger.info(f"✅ Processed image generation result from OutputItemDone for {spec_name}")
                                                finally:
                                                    self._current_agent_name = original_agent_name
                                            else:
                                                # Try processing the item directly - it might work
                                                original_agent_name = self._current_agent_name
                                                try:
                                                    self._current_agent_name = spec_name
                                                    await self._process_tool_output(item)
                                                finally:
                                                    self._current_agent_name = original_agent_name
                                
                                # Also check for text delta events
                                if isinstance(data, ResponseTextDeltaEvent):
                                    delta = data.delta
                                    if delta:
                                        # Stream text deltas to thinking UI for nested agent
                                        await self._messaging.emit_trace(
                                            agent=spec_name,
                                            kind="thinking",
                                            title=f"{spec_name} output",
                                            content=delta,
                                            meta={
                                                "stage": 4,
                                                "agent": spec_name,
                                                "is_nested_agent": True,
                                                "is_delta": True,
                                                "session_id": session_id,
                                            },
                                        )
                    
                    except Exception as e:
                        logger.warning(f"Error handling nested agent stream event for {spec_name}: {e}", exc_info=True)
                
                return handle_nested_stream
            
            # Create the stream handler for this specific agent
            stream_handler = create_stream_handler(defn.display_name, defn.id)
            
            # Convert agent to tool with streaming callback
            tool_name = f"delegate_to_{defn.id}"
            agent_tool = agent.as_tool(
                tool_name=tool_name,
                tool_description=defn.tool_description or f"Delegate tasks to {defn.display_name}. {defn.personality}",
                on_stream=stream_handler,  # Enable streaming for nested agent
            )
            agent_tools.append(agent_tool)
            self._agent_tools[tool_name] = {
                "agent_id": defn.id,
                "agent_name": defn.display_name,
                "tool": agent_tool,
            }
            
            logger.info(f"Created agent tool with streaming: {tool_name} for {defn.display_name}")
        
        # Second pass: create manager with agent tools
        manager_defn = get_agent_by_id("manager")
        has_manager = "manager" in [d.id for d in team_definitions]
        
        if manager_defn and has_manager:
            # Build team roster for manager's instructions
            team_roster = "\n".join([
                f"- **delegate_to_{d.id}**: {d.display_name} ({d.role}) - {d.tool_description or d.personality}"
                for d in team_definitions if d.id != "manager"
            ])
            
            # Build file ID section for Manager instructions
            file_id_section = ""
            if self.context.openai_file_id:
                file_id_section = f"""
═══════════════════════════════════════════════════════════════
DATASET FILE ID (CRITICAL FOR DELEGATION)
═══════════════════════════════════════════════════════════════

**OpenAI File ID: {self.context.openai_file_id}**

This file ID is already configured in all specialist Code Interpreter containers.
When delegating data analysis tasks, you MUST include this file ID in your instructions:

Example: "The dataset is available in your Code Interpreter container. 
The OpenAI File ID is {self.context.openai_file_id}. Use pandas to load and analyze it."

"""
            
            manager_agent = Agent(
                name=manager_defn.display_name,
                instructions=f"""{manager_defn.instructions}

{dataset_context}
{file_id_section}
YOUR SPECIALIST AGENT TOOLS:
{team_roster}

HOW TO USE SPECIALISTS:
- Call specialist tools with clear, specific instructions
- **CRITICAL: When delegating data analysis tasks, ALWAYS explicitly inform specialists:**
  * "The dataset is available in your Code Interpreter container"
  * "Use pandas to load and analyze the data (e.g., df = pd.read_csv(...))"
  * "The dataset file is already attached to your Code Interpreter tool - no upload needed"
  {f"* **The OpenAI File ID is {self.context.openai_file_id} - include this in your message**" if self.context.openai_file_id else ""}
  * Include the dataset preview or key columns if relevant to the task
- For INDEPENDENT tasks: call multiple specialists in parallel (they'll run concurrently)
- For DEPENDENT tasks: call specialists sequentially and use prior results
- After receiving specialist outputs, SYNTHESIZE them into a final response
- You can call the same specialist multiple times with different sub-tasks

EXAMPLE DELEGATION WITH DATASET:
"delegate_to_analyst" with:
"Analyze the sales trends in the dataset. The dataset is available in your Code Interpreter container - 
use pandas to load it (e.g., df = pd.read_csv(...)). {f"The OpenAI File ID is {self.context.openai_file_id}. " if self.context.openai_file_id else ""}The dataset contains columns: date, sales, region, product. 
Focus on identifying seasonal patterns and regional differences."

EXAMPLE WORKFLOW:
1. "delegate_to_researcher" with "Find market data on X"
2. "delegate_to_analyst" with "Analyze the sales trends in the dataset. The dataset is available in your Code Interpreter container. {f"File ID: {self.context.openai_file_id}. " if self.context.openai_file_id else ""}Use pandas to load and analyze it."
3. Synthesize research + analysis into strategic recommendations

Always provide a final, comprehensive response to the user after coordinating specialists.""",
                tools=agent_tools,  # Agent tools for delegation
                model="gpt-5",
            )
            self._agents["manager"] = manager_agent
            return manager_agent
            
        elif specialist_agents:
            # No manager - use first specialist as entry point
            first_defn = next(d for d in team_definitions if d.id != "manager")
            first_agent = specialist_agents[first_defn.id]
            
            # Give first agent access to other agents as tools
            other_tools = [
                self._agent_tools[f"delegate_to_{d.id}"]["tool"]
                for d in team_definitions 
                if d.id != "manager" and d.id != first_defn.id
            ]
            
            if other_tools:
                # Recreate first agent with additional agent tools
                first_agent = Agent(
                    name=first_defn.display_name,
                    instructions=first_agent.instructions + """

You can also delegate tasks to other team members using their specialist tools.""",
                    tools=self._get_tools_for_agent(first_defn) + other_tools,
                    model="gpt-5",
                )
                self._agents[first_defn.id] = first_agent
            
            return first_agent
        
        return None

    def _get_tools_for_agent(self, defn: AgentDefinition) -> List[Any]:
        """Get the appropriate tools for an agent based on their definition."""
        tools = []
        
        for tool in defn.tools:
            if tool == AgentTool.WEB_SEARCH:
                tools.append(WebSearchTool())
            elif tool == AgentTool.CODE_INTERPRETER:
                container_config: Dict[str, Any] = {
                    "type": "auto",
                    "memory_limit": "4g",
                }
                if self.context.openai_file_id:
                    container_config["file_ids"] = [self.context.openai_file_id]
                
                # Reuse container_id if we have one to ensure file continuity
                if self._container_id:
                    container_config["id"] = self._container_id
                    logger.debug(f"Reusing container_id for Code Interpreter: {self._container_id[:20]}...")

                config = CodeInterpreter(type="code_interpreter", container=container_config)
                tools.append(CodeInterpreterTool(tool_config=config))
            elif tool == AgentTool.IMAGE_GENERATION:
                img_config = ImageGeneration(type="image_generation", quality="auto")
                tools.append(ImageGenerationTool(tool_config=img_config))
            elif tool == AgentTool.FILE_SEARCH:
                tools.extend(self._create_local_file_tools())
            
        return tools
    
    def _create_local_file_tools(self) -> List[Any]:
        """
        Create local file tools for searching and managing session files.
        """
        session_store = self._session_store
        session_id = self._session_id
        
        @function_tool
        def list_session_files() -> str:
            """
            List all generated files in the current session.
            Returns a JSON array of file metadata including local_id, filename, mime_type, and size.
            """
            files = session_store.list_generated_files(session_id)
            if not files:
                return "No files have been generated yet in this session."
            
            result = []
            for f in files:
                result.append({
                    "local_id": f.get("local_id"),
                    "filename": f.get("filename"),
                    "mime_type": f.get("mime_type"),
                    "size_bytes": f.get("size_bytes"),
                })
            return json.dumps(result, indent=2)
        
        @function_tool
        def search_session_files(query: str, mime_type: str = "") -> str:
            """
            Search for files in the session by name or mime type.
            
            Args:
                query: Search term to match against filenames (case-insensitive)
                mime_type: Optional MIME type filter (e.g., "image/png", "text/csv")
            """
            files = session_store.list_generated_files(session_id)
            if not files:
                return "No files have been generated yet in this session."
            
            results = []
            query_lower = query.lower()
            for f in files:
                filename = f.get("filename", "").lower()
                file_mime = f.get("mime_type", "")
                
                if query_lower and query_lower not in filename:
                    continue
                if mime_type and mime_type.lower() not in file_mime.lower():
                    continue
                
                results.append({
                    "local_id": f.get("local_id"),
                    "filename": f.get("filename"),
                    "mime_type": f.get("mime_type"),
                    "size_bytes": f.get("size_bytes"),
                })
            
            if not results:
                return f"No files found matching query='{query}' mime_type='{mime_type}'"
            
            return json.dumps(results, indent=2)
        
        @function_tool
        def read_session_file_text(local_id: str, max_chars: int = 10000) -> str:
            """
            Read text content from a session file.
            
            Args:
                local_id: The unique identifier for the file
                max_chars: Maximum characters to return (default 10000)
            """
            content = session_store.get_generated_file_content(session_id, local_id)
            if content is None:
                return f"File not found with local_id: {local_id}"
            
            try:
                text = content.decode("utf-8")
                if len(text) > max_chars:
                    return text[:max_chars] + f"\n\n... [truncated, {len(text) - max_chars} more chars]"
                return text
            except UnicodeDecodeError:
                return f"File is not text-based or uses non-UTF-8 encoding."
        
        @function_tool
        def save_text_file(filename: str, content: str, mime_type: str = "text/plain") -> str:
            """
            Save a new text file to the session.
            
            Args:
                filename: Name for the file (e.g., "analysis_results.txt")
                content: Text content to save
                mime_type: MIME type (default "text/plain")
            """
            metadata = session_store.save_generated_file(
                session_id=session_id,
                content=content.encode("utf-8"),
                filename=filename,
                mime_type=mime_type,
            )
            return json.dumps({
                "status": "saved",
                "local_id": metadata.get("local_id"),
                "filename": metadata.get("filename"),
                "size_bytes": metadata.get("size_bytes"),
            }, indent=2)
        
        return [
            list_session_files,
            search_session_files,
            read_session_file_text,
            save_text_file,
        ]

    def _is_agent_tool_call(self, tool_name: str) -> Optional[Dict[str, str]]:
        """
        Check if a tool call is an agent tool invocation.
        
        Returns agent info dict if it's an agent tool, None otherwise.
        """
        if tool_name.startswith("delegate_to_"):
            agent_id = tool_name.replace("delegate_to_", "")
            agent_info = self._agent_tools.get(tool_name)
            if agent_info:
                return {
                    "agent_id": agent_info["agent_id"],
                    "agent_name": agent_info["agent_name"],
                }
        return None

    WORKFLOW_TIMEOUT_SECONDS = 600  # 10 minute timeout for the entire workflow

    async def _execute_workflow(self, entry_agent: Agent, task: str) -> tuple[str, bool]:
        """
        Execute the multi-agent workflow with streaming.
        
        Uses Runner.run_streamed() to get real-time events and
        forwards them to the frontend via WebSocket.
        """
        accumulated_output: List[str] = []
        current_message_id: Optional[str] = None
        
        # Build run configuration with reasoning effort and parallel tool calls
        # gpt-5 supports reasoning effort
        reasoning_effort = self.context.effective_reasoning_effort
        reasoning_config = Reasoning(effort=reasoning_effort) if reasoning_effort else None
        
        # Enable parallel tool calls for concurrent agent execution
        model_settings = ModelSettings(
            reasoning=reasoning_config,
            parallel_tool_calls=True,  # Enable parallel tool calls
        ) if reasoning_config else ModelSettings(parallel_tool_calls=True)
        
        run_config = RunConfig(
            model_settings=model_settings,
            group_id=self.context.effective_group_id,
        )
        
        max_turns = self.context.effective_max_turns
        
        await self._messaging.stream_log(
            "run_config",
            f"⚙️ Config: max_turns={max_turns}, reasoning={reasoning_effort or 'default'}, parallel_tools=enabled",
            agent="Manager",
        )
        
        try:
            # Start the streamed run
            result = Runner.run_streamed(
                entry_agent,
                input=task,
                max_turns=max_turns,
                run_config=run_config,
            )
            
            # Process stream events
            event_count = 0
            raw_event_types_seen = set()
            
            try:
                async for event in result.stream_events():
                    event_count += 1
                    event_type = event.type
                    
                    # Always try to extract container_id from any event
                    await self._try_extract_container_id_from_event(event)
                    
                    # Debug logging for event types
                    if event_type == "run_item_stream_event":
                        event_name = getattr(event, "name", "unknown")
                        item_type = getattr(event.item, "type", "unknown") if hasattr(event, "item") else "unknown"
                        logger.info(f"Stage 4 run_item event: name={event_name}, item_type={item_type}")
                    elif event_type == "raw_response_event":
                        data_type = type(event.data).__name__
                        if data_type not in raw_event_types_seen:
                            raw_event_types_seen.add(data_type)
                            logger.info(f"Stage 4 raw_response data type: {data_type}")
                        
                        # Check for code_interpreter specific events
                        data = event.data
                        
                        # Priority: Check for ResponseCodeInterpreterToolCall
                        if isinstance(data, ResponseCodeInterpreterToolCall):
                            cid = data.container_id
                            if cid:
                                self._track_container_id(cid)
                                # Log only on first capture
                                if cid == self._container_id and len(self._all_container_ids) == 1:
                                    await self._messaging.stream_log(
                                        "container_found",
                                        f"📦 Container ID: {cid[:20]}...",
                                        agent=self._current_agent_name,
                                    )
                            
                            # Process outputs for files
                            if data.outputs:
                                for output in data.outputs:
                                    if hasattr(output, "type") and output.type == "image":
                                        file_id = getattr(output, "file_id", None) or getattr(output, "id", None)
                                        if file_id:
                                            await self._add_generated_file({
                                                "id": file_id,
                                                "filename": getattr(output, "filename", "image.png"),
                                                "mime_type": "image/png",
                                                "container_id": cid,
                                            })
                        
                        elif hasattr(data, "type"):
                            inner_type = data.type
                            if "code_interpreter" in str(inner_type).lower():
                                logger.debug(f"Found code_interpreter event: {inner_type}")
                                # Try to extract container_id
                                if hasattr(data, "container_id"):
                                    cid = getattr(data, "container_id", None)
                                    if cid:
                                        self._track_container_id(cid)
                                # Try model_dump
                                if hasattr(data, "model_dump"):
                                    try:
                                        data_dict = data.model_dump()
                                        cid = data_dict.get("container_id")
                                        if cid:
                                            self._track_container_id(cid)
                                    except Exception:
                                        pass
                    
                    if event_type == "raw_response_event":
                        # Handle text streaming from LLM
                        if isinstance(event.data, ResponseTextDeltaEvent):
                            delta = event.data.delta
                            if delta:
                                if not current_message_id:
                                    current_message_id = await self._messaging.chat_start(
                                        sender=self._current_agent_name
                                    )
                                await self._messaging.chat_delta(
                                    current_message_id,
                                    delta,
                                    sender=self._current_agent_name,
                                )
                                accumulated_output.append(delta)
                    
                    elif event_type == "run_item_stream_event":
                        # Handle run items (tool calls, outputs, messages, reasoning)
                        item = event.item
                        item_type = item.type
                        event_name = getattr(event, "name", None)
                        
                        if event_name == "reasoning_item_created" or item_type == "reasoning_item":
                            reasoning_content = self._extract_reasoning_content(item)
                            
                            if reasoning_content:
                                await self._messaging.emit_trace(
                                    agent=self._current_agent_name,
                                    kind="thinking",
                                    title=f"{self._current_agent_name} reasoning",
                                    content=reasoning_content,
                                    meta={
                                        "stage": 4,
                                        "agent": self._current_agent_name,
                                        "is_reasoning": True,
                                    },
                                )
                            
                            await self._messaging.stream_log(
                                "reasoning",
                                f"💭 {self._current_agent_name} is thinking...",
                                agent=self._current_agent_name,
                            )
                        
                        elif event_name == "message_output_created" or item_type == "message_output_item":
                            try:
                                message_text = ItemHelpers.text_message_output(item)
                                
                                # Only emit thinking trace if this message wasn't already streamed as a chat message
                                # If current_message_id exists or accumulated_output has content, it means we're 
                                # already streaming/have streamed this message, so don't create a duplicate thinking component
                                is_being_streamed = current_message_id is not None or len(accumulated_output) > 0
                                
                                if message_text and message_text.strip() and not is_being_streamed:
                                    await self._messaging.emit_trace(
                                        agent=self._current_agent_name,
                                        kind="thinking",
                                        title=f"{self._current_agent_name} message",
                                        content=message_text[:500],
                                        meta={
                                            "stage": 4,
                                            "agent": self._current_agent_name,
                                            "is_message": True,
                                        },
                                    )
                                
                                # Process message annotations for container files
                                await self._process_message_annotations(item, message_text or "")
                            except Exception as e:
                                logger.warning(f"Error extracting message text: {e}")
                            
                            if current_message_id:
                                await self._messaging.chat_end(
                                    current_message_id,
                                    sender=self._current_agent_name,
                                )
                                current_message_id = None
                        
                        elif event_name == "tool_called" or item_type == "tool_call_item":
                            raw = getattr(item, "raw_item", None)
                            tool_name = (
                                getattr(raw, "name", None)
                                or (raw.get("name") if isinstance(raw, dict) else None)
                                or getattr(raw, "type", None)
                                or (raw.get("type") if isinstance(raw, dict) else None)
                                or getattr(item, "name", None)
                                or "unknown_tool"
                            )
                            
                            # Log tool call details for debugging
                            logger.info(f"Tool called: {tool_name}, item_type: {item_type}")
                            
                            # NOTE: Don't process image generation results here during streaming - the result isn't available yet.
                            # The tool_call_item event fires when the tool is REQUESTED, not when it completes.
                            # Results are processed in:
                            # 1. tool_call_output_item events (handled below)
                            # 2. new_items after run completes (handled in post-processing)
                            
                            # Extract container_id from any tool call that might have it
                            # Check for code_interpreter, python, or any container-related tool
                            if any(x in tool_name.lower() for x in ["code", "interpreter", "python", "container"]):
                                await self._extract_container_id_from_tool_call(raw)
                            
                            # Also try to extract from any tool call - container_id could be anywhere
                            await self._extract_container_id_from_tool_call(raw)
                            
                            # Extract tool arguments
                            tool_args = None
                            if raw:
                                if isinstance(raw, dict):
                                    tool_args = raw.get("arguments") or raw.get("input")
                                elif hasattr(raw, "arguments"):
                                    tool_args = getattr(raw, "arguments", None)
                                elif hasattr(raw, "input"):
                                    tool_args = getattr(raw, "input", None)
                            
                            if current_message_id:
                                await self._messaging.chat_end(
                                    current_message_id,
                                    sender=self._current_agent_name,
                                )
                                current_message_id = None
                            
                            # Check if this is an agent tool invocation
                            agent_info = self._is_agent_tool_call(tool_name)
                            
                            if agent_info:
                                # This is a specialist agent being invoked
                                specialist_name = agent_info["agent_name"]
                                self._current_specialist = specialist_name
                                
                                await self._messaging.stream_log(
                                    "agent_tool_call",
                                    f"🤖 Manager delegating to: {specialist_name}",
                                    agent="Manager",
                                )
                                
                                # Emit trace for agent tool invocation
                                await self._messaging.emit_trace(
                                    agent="Manager",
                                    kind="agent_tool_call",
                                    title=f"Delegating to {specialist_name}",
                                    content=tool_args if isinstance(tool_args, str) else json.dumps(tool_args, indent=2) if tool_args else None,
                                    meta={
                                        "tool": tool_name,
                                        "specialist_agent": specialist_name,
                                        "agent_id": agent_info["agent_id"],
                                        "is_agent_tool": True,
                                        "stage": 4,
                                    },
                                )
                                
                                # Update status to show specialist is working
                                await self._messaging.emit_status(
                                    agent=specialist_name,
                                    status="thinking",
                                    label=f"{specialist_name} is working...",
                                )
                            else:
                                # Regular tool call
                                await self._messaging.stream_log(
                                    "tool_call",
                                    f"🔧 {self._current_agent_name} calling: {tool_name}",
                                    agent=self._current_agent_name,
                                )
                                
                                tool_call_content = None
                                if tool_args:
                                    try:
                                        if isinstance(tool_args, str):
                                            tool_call_content = tool_args
                                        elif isinstance(tool_args, dict):
                                            tool_call_content = json.dumps(tool_args, indent=2)
                                        else:
                                            tool_call_content = str(tool_args)
                                    except Exception:
                                        tool_call_content = str(tool_args)[:500]
                                
                                await self._messaging.emit_trace(
                                    agent=self._current_agent_name,
                                    kind="tool_call",
                                    title=f"Tool: {tool_name}",
                                    content=tool_call_content,
                                    meta={
                                        "tool": tool_name,
                                        "stage": 4,
                                        "agent": self._current_agent_name,
                                    },
                                )
                            
                        elif event_name == "tool_output" or item_type == "tool_call_output_item":
                            raw = getattr(item, "raw_item", None)
                            
                            # Log tool output for debugging
                            if raw:
                                try:
                                    raw_type = type(raw).__name__
                                    if isinstance(raw, dict):
                                        tool_type = raw.get("type", "unknown")
                                        has_container = "container_id" in raw or "container" in raw
                                        logger.info(f"Tool output: type={tool_type}, has_container={has_container}, raw_type={raw_type}")
                                    elif hasattr(raw, "type"):
                                        tool_type = getattr(raw, "type", "unknown")
                                        has_container = hasattr(raw, "container_id") or hasattr(raw, "container")
                                        logger.info(f"Tool output: type={tool_type}, has_container={has_container}, raw_type={raw_type}")
                                except Exception as e:
                                    logger.debug(f"Error logging tool output: {e}")
                            
                            await self._process_tool_output(raw)
                            
                            # Determine tool name from output
                            tool_name = "Tool"
                            if raw:
                                if isinstance(raw, dict):
                                    tool_name = raw.get("name") or raw.get("type") or "Tool"
                                elif hasattr(raw, "name"):
                                    tool_name = getattr(raw, "name", "Tool")
                                elif hasattr(raw, "type"):
                                    tool_name = getattr(raw, "type", "Tool")
                            
                            output_content = self._extract_tool_output_content(item, raw)
                            
                            # Check if this was an agent tool result
                            agent_info = self._is_agent_tool_call(tool_name)
                            
                            if agent_info or self._current_specialist:
                                specialist_name = agent_info["agent_name"] if agent_info else self._current_specialist
                                
                                await self._messaging.stream_log(
                                    "agent_tool_result",
                                    f"✅ {specialist_name} completed task",
                                    agent="Manager",
                                )
                                
                                await self._messaging.emit_trace(
                                    agent="Manager",
                                    kind="agent_tool_result",
                                    title=f"{specialist_name} output",
                                    content=output_content,
                                    meta={
                                        "tool": tool_name,
                                        "specialist_agent": specialist_name,
                                        "is_agent_tool": True,
                                        "stage": 4,
                                    },
                                )
                                
                                # Sync container files after agent completes
                                # This ensures files are saved before container expires
                                if self._all_container_ids:
                                    for container_id in list(self._all_container_ids):
                                        if container_id not in self._synced_container_ids:
                                            await self._sync_single_container(container_id, specialist_name)
                                
                                # Clear specialist context
                                self._current_specialist = None
                                
                                # Update status back to Manager
                                await self._messaging.emit_status(
                                    agent="Manager",
                                    status="thinking",
                                    label="Manager synthesizing results...",
                                )
                            else:
                                await self._messaging.stream_log(
                                    "tool_result",
                                    f"✅ Tool completed: {tool_name}",
                                    agent=self._current_agent_name,
                                )
                                
                                await self._messaging.emit_trace(
                                    agent=self._current_agent_name,
                                    kind="tool_result",
                                    title=f"{tool_name} output",
                                    content=output_content,
                                    meta={
                                        "tool": tool_name,
                                        "stage": 4,
                                        "agent": self._current_agent_name,
                                    },
                                )
                    
                    elif event_type == "run_completed_stream_event":
                        logger.info("Stage 4 run completed event received")
                        break
                        
                    elif event_type == "run_error_stream_event":
                        error = getattr(event, "error", None)
                        error_msg = str(error) if error else "Unknown error"
                        logger.error(f"Stage 4 run error: {error_msg}")
                        await self._messaging.stream_log(
                            "run_error",
                            f"⚠️ Run error: {error_msg[:100]}",
                            agent=self._current_agent_name,
                        )
                        break
                
                logger.debug(f"Stage 4 stream completed. Total events: {event_count}")
            
            except (httpx.RemoteProtocolError, httpx.ConnectError, httpx.TimeoutException) as stream_error:
                # Handle network errors during streaming - continue with what we have
                logger.warning(f"Streaming error (continuing with accumulated data): {stream_error}")
                await self._messaging.stream_log(
                    "stream_warning",
                    f"⚠️ Streaming interrupted, continuing with available data...",
                    agent=self._current_agent_name,
                )
                # The accumulated_output should still have what we got before the error
            except Exception as stream_error:
                # Handle other streaming errors
                logger.warning(f"Unexpected streaming error (continuing): {stream_error}")
                await self._messaging.stream_log(
                    "stream_warning",
                    f"⚠️ Streaming error, continuing with available data...",
                    agent=self._current_agent_name,
                )
            
            was_streamed = len(accumulated_output) > 0
            
            if current_message_id:
                await self._messaging.chat_end(
                    current_message_id,
                    sender=self._current_agent_name,
                )
            
            accumulated_text = "".join(accumulated_output)
            
            # Log summary of what we captured
            logger.info(f"=== Stage 4 Event Processing Summary ===")
            logger.info(f"Total events processed: {event_count}")
            logger.info(f"Raw event types seen: {raw_event_types_seen}")
            logger.info(f"Container ID captured: {self._container_id[:20] if self._container_id else 'NONE'}")
            logger.info(f"Generated files captured: {len(self._generated_files)}")
            for f in self._generated_files:
                logger.info(f"  - File: {f.get('filename')} (id: {f.get('file_id', 'N/A')[:20] if f.get('file_id') else 'N/A'}...)")
            logger.info(f"Was streamed: {was_streamed}")
            logger.info(f"Accumulated text length: {len(accumulated_text)}")
            logger.info(f"=========================================")
            
            # Also try to extract container_id and files from final result object
            final_output = getattr(result, "final_output", None)
            logger.info(f"Stage 4 workflow: was_streamed={was_streamed}, accumulated_len={len(accumulated_text)}, container_id={self._container_id[:20] if self._container_id else 'None'}...")
            
            # Try to extract container_id from result object if we don't have it yet
            if not self._container_id:
                try:
                    logger.info("Attempting to extract container_id from result object...")
                    
                    # First, dump result structure for debugging
                    result_type = type(result).__name__
                    result_attrs = [attr for attr in dir(result) if not attr.startswith("_")][:20]
                    logger.info(f"Result type: {result_type}, attrs: {result_attrs}")
                    
                    # Check if result has a container_id attribute
                    if hasattr(result, "container_id"):
                        container_id = getattr(result, "container_id")
                        if container_id:
                            self._track_container_id(container_id)
                            await self._messaging.stream_log(
                                "container_found",
                                f"📦 Container ID: {container_id[:20]}...",
                                agent=self._current_agent_name,
                            )
                            logger.info(f"Extracted container_id from result.container_id: {container_id[:20]}...")
                    
                    # Also try to get from run object
                    if not self._container_id and hasattr(result, "run"):
                        run_obj = getattr(result, "run", None)
                        if run_obj:
                            logger.info("Checking run object for container_id...")
                            # Try to find container_id in run items
                            if hasattr(run_obj, "items"):
                                items = getattr(run_obj, "items", [])
                                logger.info(f"Found {len(items)} items in run object")
                                for run_item in items:
                                    try:
                                        # Try multiple ways to access the item
                                        item_type = None
                                        if hasattr(run_item, "type"):
                                            item_type = getattr(run_item, "type", None)
                                        elif isinstance(run_item, dict):
                                            item_type = run_item.get("type")
                                        
                                        logger.debug(f"Checking run item type: {item_type}")
                                        
                                        # Check for code_interpreter_call or tool_call items
                                        if item_type in ("code_interpreter_call", "tool_call", "code_interpreter"):
                                            container_id = None
                                            if hasattr(run_item, "container_id"):
                                                container_id = getattr(run_item, "container_id", None)
                                            elif isinstance(run_item, dict):
                                                container_id = run_item.get("container_id")
                                                # Also check container object
                                                if not container_id:
                                                    container_obj = run_item.get("container")
                                                    if isinstance(container_obj, dict):
                                                        container_id = container_obj.get("id")
                                            
                                            if container_id:
                                                self._container_id = container_id
                                                await self._messaging.stream_log(
                                                    "container_found",
                                                    f"📦 Container ID: {container_id[:20]}...",
                                                    agent=self._current_agent_name,
                                                )
                                                logger.info(f"Extracted container_id from run item: {container_id[:20]}...")
                                                break
                                    except Exception as e:
                                        logger.debug(f"Error checking run item: {e}")
                            
                            # Also check run object directly for container_id
                            if not self._container_id:
                                if hasattr(run_obj, "container_id"):
                                    container_id = getattr(run_obj, "container_id", None)
                                    if container_id:
                                        self._container_id = container_id
                                        await self._messaging.stream_log(
                                            "container_found",
                                            f"📦 Container ID: {container_id[:20]}...",
                                            agent=self._current_agent_name,
                                        )
                                        logger.info(f"Extracted container_id from run object: {container_id[:20]}...")
                    
                    # Last resort: try to get from Runner's internal state
                    if not self._container_id and hasattr(result, "_runner"):
                        runner = getattr(result, "_runner", None)
                        if runner:
                            logger.info("Checking Runner object for container_id...")
                            # Try to access runner's run object
                            if hasattr(runner, "run") and hasattr(runner.run, "items"):
                                for item in runner.run.items:
                                    if hasattr(item, "type") and "code_interpreter" in str(item.type).lower():
                                        if hasattr(item, "container_id"):
                                            container_id = getattr(item, "container_id", None)
                                            if container_id:
                                                self._container_id = container_id
                                                await self._messaging.stream_log(
                                                    "container_found",
                                                    f"📦 Container ID: {container_id[:20]}...",
                                                    agent=self._current_agent_name,
                                                )
                                                logger.info(f"Extracted container_id from Runner: {container_id[:20]}...")
                                                break
                    
                    # Process new_items for image generation results (always check, regardless of container_id)
                    # This follows the OpenAI example pattern: iterate new_items, check for tool_call_item with image_generation_call
                    if hasattr(result, "new_items"):
                        try:
                            new_items = result.new_items
                            if callable(new_items):
                                new_items = new_items()
                            logger.info(f"Checking {len(new_items) if new_items else 0} new_items for image generation results")
                            for item in (new_items or []):
                                # Match OpenAI example: only process tool_call_item types
                                item_type = getattr(item, "type", None) or (item.get("type") if isinstance(item, dict) else None)
                                if item_type != "tool_call_item":
                                    continue
                                
                                # Get raw_item (raw_call in example)
                                raw_item = getattr(item, "raw_item", None)
                                if not raw_item:
                                    continue
                                
                                # Check if this is an image_generation_call (as per OpenAI example)
                                call_type = None
                                if isinstance(raw_item, dict):
                                    call_type = raw_item.get("type")
                                elif hasattr(raw_item, "type"):
                                    call_type = getattr(raw_item, "type", None)
                                
                                if call_type == "image_generation_call":
                                    # Process the result (result field contains base64-encoded image)
                                    await self._process_image_generation_output(raw_item)
                        except Exception as e:
                            logger.debug(f"Error checking new_items for image generation: {e}")
                    
                    # Try to get container_id from new_items()
                    if not self._container_id and hasattr(result, "new_items"):
                        try:
                            new_items = result.new_items
                            if callable(new_items):
                                new_items = new_items()
                            logger.info(f"Checking {len(new_items) if new_items else 0} new_items for container_id")
                            for item in (new_items or []):
                                item_type = getattr(item, "type", None) or (item.get("type") if isinstance(item, dict) else None)
                                logger.info(f"new_item type: {item_type}, class: {type(item).__name__}")
                                
                                # Check raw_item
                                raw_item = getattr(item, "raw_item", None)
                                if raw_item:
                                    logger.info(f"  raw_item class: {type(raw_item).__name__}")
                                    
                                    # Priority: Check for ResponseCodeInterpreterToolCall
                                    if isinstance(raw_item, ResponseCodeInterpreterToolCall):
                                        container_id = raw_item.container_id
                                        if container_id:
                                            self._container_id = container_id
                                            logger.info(f"🎯 Found container_id in new_item ResponseCodeInterpreterToolCall: {container_id[:20]}...")
                                            break
                                    
                                    # Try model_dump
                                    if hasattr(raw_item, "model_dump"):
                                        try:
                                            data = raw_item.model_dump()
                                            container_id = data.get("container_id")
                                            if container_id:
                                                self._track_container_id(container_id)
                                                logger.info(f"Found container_id in new_item raw_item model_dump: {container_id[:20]}...")
                                                break
                                        except Exception:
                                            pass
                                    
                                    # Try direct access
                                    if hasattr(raw_item, "container_id"):
                                        container_id = getattr(raw_item, "container_id", None)
                                        if container_id:
                                            self._container_id = container_id
                                            logger.info(f"Found container_id in new_item raw_item attr: {container_id[:20]}...")
                                            break
                        except Exception as e:
                            logger.debug(f"Error checking new_items: {e}")
                    
                    # Try to get from to_input_list() - this should have all the data
                    if not self._container_id and hasattr(result, "to_input_list"):
                        try:
                            input_list = result.to_input_list()
                            logger.info(f"Checking {len(input_list) if input_list else 0} input_list items for container_id")
                            for item in (input_list or []):
                                if isinstance(item, dict):
                                    # Check for code_interpreter items
                                    if item.get("type") == "code_interpreter_call":
                                        container_id = item.get("container_id")
                                        if container_id:
                                            self._container_id = container_id
                                            logger.info(f"Found container_id in input_list: {container_id[:20]}...")
                                            break
                                    # Check content arrays
                                    if "content" in item and isinstance(item["content"], list):
                                        for content_item in item["content"]:
                                            if isinstance(content_item, dict) and content_item.get("type") == "code_interpreter_call":
                                                container_id = content_item.get("container_id")
                                                if container_id:
                                                    self._container_id = container_id
                                                    logger.info(f"Found container_id in content item: {container_id[:20]}...")
                                                    break
                        except Exception as e:
                            logger.debug(f"Error checking to_input_list: {e}")
                                                
                except Exception as e:
                    logger.warning(f"Could not extract container_id from result: {e}", exc_info=True)
            
            # Process accumulated text for sandbox paths and extract files
            # Do this even if we don't have container_id yet - we'll try again after sync
            if accumulated_text:
                logger.info(f"Processing accumulated text for sandbox paths (len={len(accumulated_text)})")
                if self._container_id:
                    await self._extract_sandbox_files(accumulated_text)
                else:
                    logger.warning("No container_id yet, will extract sandbox paths after container sync")
            
            if final_output is None:
                return (accumulated_text or "Analysis complete.", was_streamed)
            if isinstance(final_output, str):
                # Process final output text for sandbox paths
                logger.info(f"Processing final output text for sandbox paths (len={len(final_output)})")
                if self._container_id:
                    await self._extract_sandbox_files(final_output)
                # Combine with accumulated text
                combined_text = final_output if final_output else accumulated_text
                return (combined_text or "Analysis complete.", was_streamed)
            return (str(final_output), was_streamed)
            
        except Exception as e:
            logger.exception(f"Error in workflow execution: {e}")
            
            if current_message_id:
                await self._messaging.chat_end(
                    current_message_id,
                    sender=self._current_agent_name,
                )
            
            raise

    def _normalize_tool_name(self, raw_name: str) -> str:
        """
        Normalize tool names from OpenAI SDK format to human-readable names.
        
        Examples:
        - "code_interpreter_call" -> "code_interpreter"
        - "web_search_call" -> "web_search"
        - "function_call" -> "function"
        """
        if not raw_name:
            return "unknown_tool"
        
        name = raw_name.lower()
        
        # Map common OpenAI hosted tool patterns
        tool_mappings = {
            "code_interpreter": "code_interpreter",
            "code_interpreter_call": "code_interpreter",
            "web_search": "web_search",
            "web_search_call": "web_search",
            "file_search": "file_search",
            "file_search_call": "file_search",
            "image_generation": "image_generation",
            "dalle": "image_generation",
            "computer_use": "computer_use",
        }
        
        # Check for direct matches first
        if name in tool_mappings:
            return tool_mappings[name]
        
        # Check for partial matches
        for pattern, display_name in tool_mappings.items():
            if pattern in name:
                return display_name
        
        # Remove common suffixes
        for suffix in ("_call", "_item", "_output"):
            if name.endswith(suffix):
                return raw_name[:-len(suffix)]
        
        # Return original if no normalization needed
        return raw_name if raw_name != "unknown_tool" else "unknown_tool"

    def _extract_reasoning_content(self, item: Any) -> Optional[str]:
        """Extract reasoning/thinking content from a ReasoningItem."""
        reasoning_content = None
        
        try:
            reasoning_content = getattr(item, "text", None)
            
            if not reasoning_content:
                summary = getattr(item, "summary", None)
                if summary:
                    if isinstance(summary, list) and len(summary) > 0:
                        reasoning_content = "\n".join(str(s) for s in summary if s)
                    elif isinstance(summary, str):
                        reasoning_content = summary
            
            if not reasoning_content:
                raw = getattr(item, "raw_item", None)
                if raw:
                    raw_summary = getattr(raw, "summary", None)
                    if raw_summary:
                        if isinstance(raw_summary, list) and len(raw_summary) > 0:
                            reasoning_content = "\n".join(str(s) for s in raw_summary if s)
                        elif isinstance(raw_summary, str):
                            reasoning_content = raw_summary
                    if not reasoning_content:
                        raw_text = getattr(raw, "text", None)
                        if raw_text:
                            reasoning_content = str(raw_text)
                    if not reasoning_content:
                        raw_content = getattr(raw, "content", None)
                        if raw_content:
                            reasoning_content = str(raw_content)
            
            if not reasoning_content:
                encrypted = getattr(item, "encrypted_content", None) or (
                    getattr(getattr(item, "raw_item", None), "encrypted_content", None) if hasattr(item, "raw_item") else None
                )
                if encrypted:
                    reasoning_content = "[Reasoning in progress - content encrypted]"
            
            if reasoning_content:
                reasoning_content = str(reasoning_content).strip()
                if not reasoning_content:
                    reasoning_content = None
                    
        except Exception as e:
            logger.warning(f"Error extracting reasoning content: {e}")
            reasoning_content = None
        
        return reasoning_content

    def _extract_tool_output_content(self, item: Any, raw_item: Any) -> str:
        """Extract full text content from a tool output item."""
        output_text = ""
        
        try:
            if hasattr(ItemHelpers, "text_tool_output"):
                try:
                    output_text = ItemHelpers.text_tool_output(item)
                    if output_text:
                        return output_text
                except (AttributeError, TypeError):
                    pass
            
            output = getattr(item, "output", None)
            if output:
                if isinstance(output, str):
                    output_text = output
                elif isinstance(output, list):
                    text_parts = []
                    for part in output:
                        if isinstance(part, str):
                            text_parts.append(part)
                        elif isinstance(part, dict):
                            text = part.get("text") or part.get("content") or part.get("output")
                            if text:
                                text_parts.append(str(text))
                        else:
                            text_parts.append(str(part))
                    output_text = "\n".join(text_parts)
                else:
                    output_text = str(output)
            
            if not output_text and raw_item:
                if isinstance(raw_item, dict):
                    output_text = (
                        raw_item.get("output")
                        or raw_item.get("result")
                        or raw_item.get("content")
                        or raw_item.get("text")
                    )
                    if output_text and not isinstance(output_text, str):
                        output_text = str(output_text)
                elif hasattr(raw_item, "output"):
                    output_text = str(getattr(raw_item, "output", ""))
                elif hasattr(raw_item, "result"):
                    output_text = str(getattr(raw_item, "result", ""))
            
            if not output_text:
                output_text = str(item)
                
        except Exception as e:
            logger.warning(f"Error extracting tool output content: {e}")
            output_text = f"[Tool output - extraction error: {str(e)}]"
        
        return output_text if output_text else "[Tool completed - no output text]"

    async def _process_tool_output(self, raw_item: Any) -> None:
        """Extract container_id and file information from a tool call output."""
        if raw_item is None:
            return
        
        try:
            call_type = getattr(raw_item, "type", None)
            if isinstance(raw_item, dict):
                call_type = raw_item.get("type")
            
            logger.info(f"Processing tool output: type={call_type}, raw_type={type(raw_item).__name__}, current_container_id={self._container_id[:20] if self._container_id else 'None'}...")
            
            # Priority check: Is this a ResponseCodeInterpreterToolCall?
            if isinstance(raw_item, ResponseCodeInterpreterToolCall):
                container_id = raw_item.container_id
                if container_id and not self._container_id:
                    self._container_id = container_id
                    await self._messaging.stream_log(
                        "container_found",
                        f"📦 Container ID: {container_id[:20]}...",
                        agent=self._current_agent_name,
                    )
                    logger.info(f"🎯 Extracted container_id from ResponseCodeInterpreterToolCall: {container_id[:20]}...")
                
                # Also process outputs for files
                if raw_item.outputs:
                    for output in raw_item.outputs:
                        if hasattr(output, "type") and output.type == "image":
                            # Image output
                            file_id = getattr(output, "file_id", None) or getattr(output, "id", None)
                            if file_id:
                                await self._add_generated_file({
                                    "id": file_id,
                                    "filename": getattr(output, "filename", "image.png"),
                                    "mime_type": "image/png",
                                    "container_id": container_id,
                                })
                return
            
            if call_type == "image_generation_call":
                await self._process_image_generation_output(raw_item)
                return
            
            if hasattr(raw_item, "model_dump"):
                data = raw_item.model_dump()
            elif hasattr(raw_item, "dict"):
                data = raw_item.dict()
            elif isinstance(raw_item, dict):
                data = raw_item
            else:
                # Try to convert to dict by accessing common attributes
                data = {}
                for attr in ["type", "container_id", "container", "output", "annotations"]:
                    if hasattr(raw_item, attr):
                        data[attr] = getattr(raw_item, attr)
                if not data:
                    data = {"raw": str(raw_item)[:500]}  # Limit raw string length
            
            logger.debug(f"Tool output data keys: {list(data.keys()) if isinstance(data, dict) else 'not a dict'}")
            
            if data.get("type") == "image_generation_call":
                await self._process_image_generation_output(data)
                return
            
            # Extract container_id - try multiple locations
            container_id = (
                data.get("container_id")
                or data.get("container", {}).get("id") if isinstance(data.get("container"), dict) else None
            )
            
            # For code_interpreter, check the call itself
            if not container_id and (data.get("type") == "code_interpreter_call" or call_type == "code_interpreter_call"):
                # Code interpreter calls have container_id at the top level
                container_id = data.get("container_id")
                logger.debug(f"Checked code_interpreter_call for container_id: {container_id}")
            
            # Also check in output
            if not container_id and "output" in data:
                output = data["output"]
                if isinstance(output, dict):
                    container_id = output.get("container_id")
                    logger.debug(f"Checked output dict for container_id: {container_id}")
                elif isinstance(output, list):
                    # Check first output item for container_id
                    for out_item in output:
                        if isinstance(out_item, dict):
                            if out_item.get("container_id"):
                                container_id = out_item.get("container_id")
                                logger.debug(f"Found container_id in output list item: {container_id}")
                                break
            
            # Try to get from container object if it's not a dict
            if not container_id and hasattr(raw_item, "container"):
                container_obj = getattr(raw_item, "container", None)
                if container_obj:
                    if isinstance(container_obj, dict):
                        container_id = container_obj.get("id")
                    elif hasattr(container_obj, "id"):
                        container_id = getattr(container_obj, "id", None)
                    logger.debug(f"Checked container object for container_id: {container_id}")
            
            if container_id and not self._container_id:
                self._container_id = container_id
                await self._messaging.stream_log(
                    "container_found",
                    f"📦 Container ID: {container_id[:20]}...",
                    agent=self._current_agent_name,
                )
                logger.info(f"✅ Extracted container_id from tool output: {container_id[:20]}...")
            elif not container_id:
                logger.debug(f"No container_id found in tool output. Data type: {type(data)}, keys: {list(data.keys()) if isinstance(data, dict) else 'N/A'}")
            
            # Process output for files
            output = data.get("output", [])
            if isinstance(output, list):
                for result in output:
                    if isinstance(result, dict):
                        result_type = result.get("type")
                        if result_type == "files":
                            files = result.get("files", [])
                            for file_info in files:
                                await self._add_generated_file(file_info)
                        elif result_type == "image":
                            file_id = result.get("file_id") or result.get("id")
                            if file_id:
                                await self._add_generated_file({
                                    "id": file_id,
                                    "filename": result.get("filename", "image.png"),
                                    "mime_type": result.get("mime_type", "image/png"),
                                })
            
            # Process annotations for container_file_citation
            annotations = data.get("annotations", [])
            if isinstance(annotations, list):
                processed_file_ids = {f.get("file_id") for f in self._generated_files}
                for ann in annotations:
                    if isinstance(ann, dict):
                        ann_type = ann.get("type")
                        if ann_type == "container_file_citation":
                            file_id = ann.get("file_id")
                            container = ann.get("container_id") or container_id
                            if file_id and file_id not in processed_file_ids:
                                filename = ann.get("filename", "file")
                                await self._add_generated_file({
                                    "id": file_id,
                                    "filename": filename,
                                    "container_id": container,
                                })
                                if container and not self._container_id:
                                    self._container_id = container
                                    await self._messaging.stream_log(
                                        "container_found",
                                        f"📦 Container ID: {container[:20]}...",
                                        agent=self._current_agent_name,
                                    )
                                    
        except Exception as e:
            logger.warning(f"Error processing tool output: {e}")

    async def _add_generated_file(self, file_info: Dict[str, Any]) -> None:
        """Add a file to the generated files list if not already present."""
        file_id = file_info.get("id") or file_info.get("file_id")
        if not file_id:
            return
        
        for existing in self._generated_files:
            if existing.get("file_id") == file_id:
                return
        
        filename = file_info.get("filename", "file")
        mime_type = file_info.get("mime_type") or self._detect_mime_type(filename)
        container_id = file_info.get("container_id") or self._container_id
        
        self._generated_files.append({
            "file_id": file_id,
            "filename": filename,
            "mime_type": mime_type,
            "container_id": container_id,
        })
        
        # Save filename mapping for the polling service to use
        # This ensures polling can use descriptive names instead of cfile_xxx
        if filename and not filename.startswith("cfile_"):
            self._session_store.save_file_name_mapping(
                session_id=self._session_id,
                file_id=file_id,
                filename=filename,
                container_id=container_id,
            )
        
        await self._messaging.stream_log(
            "file_generated",
            f"📁 Found file: {filename}",
            agent=self._current_agent_name,
        )

    def _detect_mime_type(self, filename: str) -> str:
        """Detect MIME type from filename extension."""
        ext = filename.lower().split(".")[-1] if "." in filename else ""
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
            "html": "text/html",
            "txt": "text/plain",
            "md": "text/markdown",
            "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "xls": "application/vnd.ms-excel",
        }
        return mime_map.get(ext, "application/octet-stream")

    async def _try_extract_container_id_from_event(self, event: Any) -> None:
        """
        Comprehensive container_id extraction from any event.
        This is called for EVERY event to ensure we catch container_id wherever it appears.
        """
        if self._container_id:
            return  # Already have container_id
            
        try:
            container_id = None
            event_type = getattr(event, "type", None)
            
            # Priority: Check if event.data is a ResponseCodeInterpreterToolCall
            if hasattr(event, "data"):
                data = event.data
                if isinstance(data, ResponseCodeInterpreterToolCall):
                    container_id = data.container_id
                    if container_id:
                        logger.info(f"🎯 Found container_id from ResponseCodeInterpreterToolCall: {container_id[:20]}...")
                        self._container_id = container_id
                        await self._messaging.stream_log(
                            "container_found",
                            f"📦 Container ID found: {container_id[:20]}...",
                            agent=self._current_agent_name,
                        )
                        return
            
            # Method 1: Direct access on event
            if hasattr(event, "container_id"):
                container_id = getattr(event, "container_id", None)
                if container_id:
                    logger.info(f"Found container_id on event: {container_id[:20]}...")
            
            # Method 2: Check event.data
            if not container_id and hasattr(event, "data"):
                data = event.data
                if hasattr(data, "container_id"):
                    container_id = getattr(data, "container_id", None)
                    if container_id:
                        logger.info(f"Found container_id on event.data: {container_id[:20]}...")
                elif isinstance(data, dict) and "container_id" in data:
                    container_id = data.get("container_id")
                    if container_id:
                        logger.info(f"Found container_id in event.data dict: {container_id[:20]}...")
            
            # Method 3: Check event.item for run_item_stream_event
            if not container_id and hasattr(event, "item"):
                item = event.item
                
                # Check item directly
                if hasattr(item, "container_id"):
                    container_id = getattr(item, "container_id", None)
                    if container_id:
                        logger.info(f"Found container_id on event.item: {container_id[:20]}...")
                
                # Check item.raw_item
                if not container_id and hasattr(item, "raw_item"):
                    raw_item = item.raw_item
                    if hasattr(raw_item, "container_id"):
                        container_id = getattr(raw_item, "container_id", None)
                        if container_id:
                            logger.info(f"Found container_id on event.item.raw_item: {container_id[:20]}...")
                    elif isinstance(raw_item, dict):
                        container_id = raw_item.get("container_id")
                        if container_id:
                            logger.info(f"Found container_id in event.item.raw_item dict: {container_id[:20]}...")
                        # Also check container sub-object
                        if not container_id:
                            container_obj = raw_item.get("container")
                            if isinstance(container_obj, dict):
                                container_id = container_obj.get("id")
                                if container_id:
                                    logger.info(f"Found container_id in raw_item.container.id: {container_id[:20]}...")
                
                # Check if item type is code_interpreter related
                item_type = getattr(item, "type", None)
                if not container_id and item_type and "code_interpreter" in str(item_type).lower():
                    # Try model_dump for pydantic objects
                    if hasattr(item, "model_dump"):
                        try:
                            data = item.model_dump()
                            container_id = data.get("container_id")
                            if container_id:
                                logger.info(f"Found container_id from code_interpreter item model_dump: {container_id[:20]}...")
                        except Exception:
                            pass
            
            # Method 4: For raw_response_event, check deeper structures
            if not container_id and event_type == "raw_response_event" and hasattr(event, "data"):
                data = event.data
                # Some raw response events have nested structures
                if hasattr(data, "model_dump"):
                    try:
                        data_dict = data.model_dump()
                        container_id = data_dict.get("container_id")
                        if container_id:
                            logger.info(f"Found container_id from raw_response model_dump: {container_id[:20]}...")
                        if not container_id and isinstance(data_dict.get("container"), dict):
                            container_id = data_dict["container"].get("id")
                            if container_id:
                                logger.info(f"Found container_id from raw_response container.id: {container_id[:20]}...")
                    except Exception:
                        pass
            
            if container_id:
                self._container_id = container_id
                await self._messaging.stream_log(
                    "container_found",
                    f"📦 Container ID found: {container_id[:20]}...",
                    agent=self._current_agent_name,
                )
                logger.info(f"✅ Successfully captured container_id: {container_id}")
                
        except Exception as e:
            logger.debug(f"Error in _try_extract_container_id_from_event: {e}")

    async def _extract_container_id_from_tool_call(self, raw_item: Any) -> None:
        """Extract container_id from a code_interpreter tool call."""
        if raw_item is None:
            return
        
        if self._container_id:
            return  # Already have container_id
        
        try:
            container_id = None
            
            # Log raw item structure for debugging
            if raw_item:
                raw_type = type(raw_item).__name__
                logger.debug(f"Extracting container_id from raw_item type: {raw_type}")
                
                # Try to dump attributes for debugging
                if hasattr(raw_item, "__dict__"):
                    attrs = list(raw_item.__dict__.keys())[:10]  # First 10 attrs
                    logger.debug(f"Raw item attributes: {attrs}")
                elif isinstance(raw_item, dict):
                    keys = list(raw_item.keys())[:10]
                    logger.debug(f"Raw item dict keys: {keys}")
            
            # Method 1: Direct attribute access
            if hasattr(raw_item, "container_id"):
                container_id = getattr(raw_item, "container_id", None)
                if container_id:
                    logger.info(f"Found container_id via direct attribute: {container_id[:20]}...")
            
            # Method 2: Dict access
            if not container_id and isinstance(raw_item, dict):
                container_id = raw_item.get("container_id")
                if container_id:
                    logger.info(f"Found container_id via dict access: {container_id[:20]}...")
                
                # Check nested container object
                if not container_id:
                    container_obj = raw_item.get("container")
                    if isinstance(container_obj, dict):
                        container_id = container_obj.get("id")
                        if container_id:
                            logger.info(f"Found container_id via nested container.id: {container_id[:20]}...")
                    elif isinstance(container_obj, str):
                        container_id = container_obj
                        if container_id:
                            logger.info(f"Found container_id via container string: {container_id[:20]}...")
            
            # Method 3: Container attribute
            if not container_id and hasattr(raw_item, "container"):
                container = getattr(raw_item, "container", None)
                if container:
                    if isinstance(container, dict):
                        container_id = container.get("id")
                    elif isinstance(container, str):
                        container_id = container
                    elif hasattr(container, "id"):
                        container_id = getattr(container, "id", None)
                    if container_id:
                        logger.info(f"Found container_id via container attribute: {container_id[:20]}...")
            
            # Method 4: Try model_dump for pydantic objects
            if not container_id and hasattr(raw_item, "model_dump"):
                try:
                    data = raw_item.model_dump()
                    container_id = data.get("container_id") or data.get("container", {}).get("id") if isinstance(data.get("container"), dict) else None
                    if container_id:
                        logger.info(f"Found container_id via model_dump: {container_id[:20]}...")
                except Exception:
                    pass
            
            # Method 5: Check output list for container_id
            if not container_id:
                output = None
                if isinstance(raw_item, dict):
                    output = raw_item.get("output")
                elif hasattr(raw_item, "output"):
                    output = getattr(raw_item, "output", None)
                
                if isinstance(output, list):
                    for item in output:
                        if isinstance(item, dict) and item.get("container_id"):
                            container_id = item.get("container_id")
                            logger.info(f"Found container_id in output list: {container_id[:20]}...")
                            break
                elif isinstance(output, dict) and output.get("container_id"):
                    container_id = output.get("container_id")
                    logger.info(f"Found container_id in output dict: {container_id[:20]}...")
            
            if container_id:
                self._container_id = container_id
                await self._messaging.stream_log(
                    "container_found",
                    f"📦 Container ID: {container_id[:20]}...",
                    agent=self._current_agent_name,
                )
                logger.info(f"✅ Successfully extracted container_id: {container_id[:20]}...")
            else:
                logger.debug("No container_id found in this tool call")
                
        except Exception as e:
            logger.warning(f"Error extracting container_id from tool call: {e}", exc_info=True)

    async def _process_message_annotations(self, item: Any, message_text: str) -> None:
        """Process message annotations to extract container file citations and web search citations."""
        if item is None:
            return
        
        try:
            # Get annotations from the item
            annotations = []
            
            # Try different ways to access annotations
            if hasattr(item, "annotations"):
                annotations = getattr(item, "annotations", [])
            elif hasattr(item, "raw_item"):
                raw = getattr(item, "raw_item", None)
                if raw:
                    if isinstance(raw, dict):
                        # Check content array for annotations
                        content = raw.get("content", [])
                        for content_item in content:
                            if isinstance(content_item, dict):
                                anns = content_item.get("annotations", [])
                                if anns:
                                    annotations.extend(anns)
                    elif hasattr(raw, "content"):
                        content = getattr(raw, "content", [])
                        for content_item in content:
                            if hasattr(content_item, "annotations"):
                                anns = getattr(content_item, "annotations", [])
                                if anns:
                                    annotations.extend(anns)
            
            # Process container_file_citation annotations
            processed_file_ids = {f.get("file_id") for f in self._generated_files}
            
            # Track citations found in this batch
            citations_found_this_batch = 0
            
            for ann in annotations:
                if isinstance(ann, dict):
                    ann_type = ann.get("type")
                    
                    # Process container file citations
                    if ann_type == "container_file_citation":
                        file_id = ann.get("file_id")
                        container_id = ann.get("container_id")
                        filename = ann.get("filename", "file")
                        
                        if file_id and file_id not in processed_file_ids:
                            mime_type = ContainerFile.detect_mime_type(filename)
                            
                            self._generated_files.append({
                                "file_id": file_id,
                                "filename": filename,
                                "mime_type": mime_type,
                                "container_id": container_id or self._container_id,
                            })
                            processed_file_ids.add(file_id)
                            
                            # Update container_id if we got one from annotation
                            if container_id and not self._container_id:
                                self._container_id = container_id
                                await self._messaging.stream_log(
                                    "container_found",
                                    f"📦 Container ID: {container_id[:20]}...",
                                    agent=self._current_agent_name,
                                )
                            
                            await self._messaging.stream_log(
                                "file_generated",
                                f"📁 Found annotated file: {filename}",
                                agent=self._current_agent_name,
                            )
                            logger.info(f"Extracted file from annotation: {filename} (file_id={file_id[:20]}...)")
                    
                    # Process web search citations
                    elif ann_type == "url_citation":
                        citation = WebSearchCitation.from_annotation(ann)
                        if citation and citation.url not in self._processed_citation_urls:
                            self._processed_citation_urls.add(citation.url)
                            citations_found_this_batch += 1
                            
                            # Log summary when we first find citations
                            if not self._citation_summary_logged and len(self._processed_citation_urls) > 0:
                                await self._messaging.stream_log(
                                    "web_citations",
                                    f"📚 Found {len(self._processed_citation_urls)} web source(s)",
                                    agent=self._current_agent_name,
                                )
                                self._citation_summary_logged = True
                            
                            # Send citation to frontend (limit to first 5 to avoid spam)
                            if len(self._processed_citation_urls) <= 5:
                                title = citation.title[:50] + "..." if len(citation.title) > 50 else citation.title
                                await self._messaging.stream_log(
                                    f"citation_{len(self._processed_citation_urls) - 1}",
                                    f"🔗 [{title}]({citation.url})",
                                    agent=self._current_agent_name,
                                )
                            elif len(self._processed_citation_urls) == 6:
                                # Log that there are more citations
                                remaining = len(self._processed_citation_urls) - 5
                                await self._messaging.stream_log(
                                    "more_citations",
                                    f"   ... and {remaining} more source(s)",
                                    agent=self._current_agent_name,
                                )
                            
                            logger.info(f"Extracted web search citation: {citation.title[:50]} ({citation.url})")
            
            # Update summary if we found more citations after the initial summary
            if citations_found_this_batch > 0 and self._citation_summary_logged:
                # Update the summary with new total (only if we're still under the limit)
                if len(self._processed_citation_urls) <= 5:
                    # Summary already logged, individual citations logged above
                    pass
            
        except Exception as e:
            logger.warning(f"Error processing message annotations: {e}")

    async def _extract_sandbox_files(self, text: str) -> None:
        """Extract sandbox file paths from response text and add them to generated files."""
        if not text:
            return
        
        if not self._container_id:
            logger.warning(f"Cannot extract sandbox files: no container_id. Text length: {len(text)}")
            return
        
        try:
            sandbox_paths = extract_sandbox_paths(text)
            if not sandbox_paths:
                logger.debug(f"No sandbox paths found in text (len={len(text)})")
                return
            
            logger.info(f"Found {len(sandbox_paths)} sandbox path(s): {sandbox_paths}")
            await self._messaging.stream_log(
                "sandbox_paths",
                f"🔍 Found {len(sandbox_paths)} sandbox path(s) in text",
                agent=self._current_agent_name,
            )
            
            processed_file_ids = {f.get("file_id") for f in self._generated_files}
            
            for path in sandbox_paths:
                try:
                    logger.info(f"Looking for file at path: {path} in container: {self._container_id[:20]}...")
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
                            processed_file_ids.add(file_id)
                            await self._messaging.stream_log(
                                "file_from_path",
                                f"📁 Found file from path: {filename}",
                                agent=self._current_agent_name,
                            )
                            logger.info(f"Successfully added file from path: {filename} (file_id={file_id[:20]}...)")
                        else:
                            logger.debug(f"File {path} already processed or missing file_id")
                    else:
                        logger.warning(f"Could not find file for path: {path} in container {self._container_id[:20]}...")
                except Exception as e:
                    logger.warning(f"Error finding file for path {path}: {e}", exc_info=True)
                    
        except Exception as e:
            logger.warning(f"Error extracting sandbox paths: {e}", exc_info=True)

    async def _process_image_generation_output(self, raw_item: Any) -> None:
        """Process an image generation tool output and save the image to the session store."""
        try:
            logger.info(f"Processing image generation output for agent: {self._current_agent_name}")
            
            if isinstance(raw_item, dict):
                img_result = raw_item.get("result")
            else:
                img_result = getattr(raw_item, "result", None)
            
            if not img_result or not isinstance(img_result, str):
                logger.warning(f"No valid image result found in image_generation_call. Type: {type(img_result)}, Value: {str(img_result)[:100] if img_result else 'None'}")
                return
            
            logger.info(f"Found image result string, length: {len(img_result)} chars")
            
            try:
                image_bytes = base64.b64decode(img_result)
            except Exception as decode_err:
                logger.warning(f"Failed to decode base64 image: {decode_err}")
                return
            
            timestamp = int(time.time() * 1000)
            filename = f"generated_image_{timestamp}.png"
            
            metadata = self._session_store.save_generated_file(
                session_id=self._session_id,
                content=image_bytes,
                filename=filename,
                mime_type="image/png",
                original_file_id=None,
            )
            
            local_id = metadata.get("local_id", "")
            local_path = metadata.get("path", "")
            size_bytes = metadata.get("size_bytes", 0)
            
            # Log that image is saved locally
            logger.info(
                f"Image generation output saved locally: {filename}, "
                f"local_id={local_id}, path={local_path}, size={size_bytes} bytes"
            )
            
            await self._messaging.stream_log(
                "image_generated",
                f"🖼️ Generated image saved locally: {filename} ({size_bytes} bytes)",
                agent=self._current_agent_name,
            )
            
            # Send image the same way as code interpreter files (with download_url)
            # This ensures consistency and provides download links in the frontend
            file_data_b64 = base64.b64encode(image_bytes).decode("utf-8")
            file_message = json.dumps({
                "type": "image",
                "data": file_data_b64,
                "mime_type": "image/png",
                "filename": filename,
                "local_id": local_id,
                "download_url": f"/session/{self._session_id}/files/{local_id}/download",
            })
            await self._messaging.send_chat(file_message, sender=self._current_agent_name)
            
            logger.info(f"Image generation output sent to frontend: {filename}, local_id={local_id}")
            
        except Exception as e:
            logger.warning(f"Error processing image generation output: {e}")

    def _register_container(self, container_id: str) -> None:
        """
        Register a container ID with keep-alive and session metadata.
        
        This ensures containers stay alive for the entire session.
        """
        if not container_id:
            return
        
        # Track in local set
        self._all_container_ids.add(container_id)
        if not self._container_id:
            self._container_id = container_id
        
        # Register with session-level keep-alive
        if self._keepalive:
            self._keepalive.add_container(self._session_id, container_id)
        
        # Save to session metadata
        self._session_store.save_container_id(self._session_id, container_id)
        logger.debug(f"Registered container: {container_id[:20]}...")
    
    def _track_container_id(self, container_id: str) -> None:
        """
        Track a container_id for later file syncing.
        
        This method:
        1. Sets the primary container_id if not already set
        2. Adds to the set of all container IDs for syncing
        3. Registers with keep-alive service
        """
        if not container_id:
            return
        
        # Always track in the set
        self._all_container_ids.add(container_id)
        
        # Set primary container_id if not already set
        if not self._container_id:
            self._container_id = container_id
        
        # Register with session-level keep-alive
        if self._keepalive:
            self._keepalive.add_container(self._session_id, container_id)
        
        # Save to session metadata
        self._session_store.save_container_id(self._session_id, container_id)
        """
        Track a container_id for later file syncing.
        
        This method:
        1. Sets the primary container_id if not already set
        2. Adds to the set of all container IDs for syncing
        """
        if not container_id:
            return
            
        # Always track in the set
        self._all_container_ids.add(container_id)
        
        # Set primary container_id if not already set
        if not self._container_id:
            self._container_id = container_id
            logger.info(f"🎯 Primary container_id set: {container_id[:20]}...")
    
    async def _sync_single_container(self, container_id: str, agent_name: str = "Manager") -> None:
        """
        Sync files from a single container to local storage.
        
        Called after each agent completes to ensure files are saved before
        the container expires.
        
        Args:
            container_id: The container ID to sync
            agent_name: Name of the agent that used this container
        """
        if not container_id:
            return
            
        # Skip if already synced
        if container_id in self._synced_container_ids:
            logger.debug(f"Container {container_id[:20]}... already synced, skipping")
            return
        
        try:
            logger.info(f"🔄 Syncing container files for {agent_name}: {container_id[:20]}...")
            
            # Get files before sync to identify new ones
            files_before = set()
            try:
                existing = self._session_store.list_generated_files(self._session_id)
                files_before = {f.get("local_id") for f in existing if f.get("local_id")}
            except Exception:
                pass
            
            result = await self._container_sync.sync_container_files(
                container_id=container_id,
                session_id=self._session_id,
            )
            
            # Mark as synced regardless of result
            self._synced_container_ids.add(container_id)
            
            if result.files_synced > 0:
                await self._messaging.stream_log(
                    "container_sync",
                    f"📂 {agent_name}: Saved {result.files_synced} file(s)",
                    agent=agent_name,
                )
                logger.info(f"Container sync complete: {result.files_synced} synced, {result.files_skipped} skipped")
                
                # Emit newly synced files to frontend
                try:
                    all_files = self._session_store.list_generated_files(self._session_id)
                    for file_meta in all_files:
                        local_id = file_meta.get("local_id")
                        if local_id and local_id not in files_before:
                            # This is a newly synced file
                            await self._emit_synced_file(file_meta, agent_name)
                except Exception as e:
                    logger.warning(f"Error emitting synced files: {e}")
            else:
                logger.debug(f"Container sync: no new files to sync")
                
            if result.errors:
                for error in result.errors[:2]:
                    logger.warning(f"Container sync error: {error}")
                    
        except Exception as e:
            logger.error(f"Container sync failed for {container_id[:20]}...: {e}")
            # Still mark as synced to avoid retrying on known failures
            self._synced_container_ids.add(container_id)
    
    async def _emit_synced_file(self, file_meta: Dict[str, Any], agent_name: str) -> None:
        """Emit a synced file to the frontend."""
        try:
            filename = file_meta.get("filename", "file")
            mime_type = file_meta.get("mime_type", "application/octet-stream")
            local_id = file_meta.get("local_id")
            file_path = file_meta.get("path")
            
            if not file_path:
                return
            
            # Determine file type for frontend
            if mime_type.startswith("image/"):
                file_type = "image"
            elif mime_type == "application/pdf":
                file_type = "pdf"
            else:
                file_type = "file"
            
            # Read file content for image preview
            file_data = None
            if file_type == "image":
                try:
                    with open(file_path, "rb") as f:
                        import base64
                        file_data = base64.b64encode(f.read()).decode("utf-8")
                except Exception:
                    pass
            
            # Emit to frontend
            await self._messaging.emit_file_attachment(
                file_type=file_type,
                file_name=filename,
                mime_type=mime_type,
                file_data=file_data,
                local_id=local_id,
            )
            
            logger.debug(f"Emitted synced file to frontend: {filename}")
            
        except Exception as e:
            logger.warning(f"Error emitting synced file: {e}")
    
    async def _sync_container_files(self) -> None:
        """Sync ALL files from all containers used in this run to local storage."""
        # Gather all container IDs
        all_containers = set(self._all_container_ids)
        if self._container_id:
            all_containers.add(self._container_id)
        
        if not all_containers:
            logger.info("No container_ids available, skipping container sync")
            return
        
        # Filter out already-synced containers
        containers_to_sync = all_containers - self._synced_container_ids
        
        if not containers_to_sync:
            logger.info("All containers already synced")
            return
        
        try:
            await self._messaging.stream_log(
                "container_sync_start",
                f"🔄 Syncing files from {len(containers_to_sync)} container(s)...",
                agent="Manager",
            )
            
            total_synced = 0
            total_skipped = 0
            total_errors: List[str] = []
            
            for container_id in containers_to_sync:
                result = await self._container_sync.sync_container_files(
                    container_id=container_id,
                    session_id=self._session_id,
                )
                
                self._synced_container_ids.add(container_id)
                total_synced += result.files_synced
                total_skipped += result.files_skipped
                total_errors.extend(result.errors)
            
            if total_synced > 0 or not total_errors:
                await self._messaging.stream_log(
                    "container_sync_complete",
                    f"✅ Final sync: {total_synced} file(s) saved, {total_skipped} skipped",
                    agent="Manager",
                )
            else:
                await self._messaging.stream_log(
                    "container_sync_warning",
                    f"⚠️ Container sync completed with {len(total_errors)} error(s)",
                    agent="Manager",
                )
                for error in total_errors[:3]:
                    logger.warning(f"Container sync error: {error}")
                    
        except Exception as e:
            logger.error(f"Container sync failed: {e}")
            await self._messaging.stream_log(
                "container_sync_error",
                f"⚠️ Container sync error (continuing): {str(e)[:100]}",
                agent="Manager",
            )

    async def _send_generated_files(self) -> None:
        """Download files from container, store locally, and send to frontend."""
        if not self._generated_files:
            return

        for file_info in self._generated_files:
            try:
                container_id = file_info.get("container_id") or self._container_id
                file_id = file_info.get("file_id")
                filename = file_info.get("filename", "file")
                mime_type = file_info.get("mime_type", "application/octet-stream")
                
                if not container_id or not file_id:
                    logger.warning(f"Missing container_id or file_id for {filename}")
                    continue
                
                file_data = await self._file_manager.download_file(container_id, file_id)
                
                if not file_data:
                    logger.warning(f"Could not download file {filename} from container")
                    continue
                
                stored_file = self._session_store.save_generated_file(
                    session_id=self._session_id,
                    content=file_data,
                    filename=filename,
                    mime_type=mime_type,
                    original_file_id=file_id,
                )
                
                local_id = stored_file["local_id"]
                local_path = stored_file["path"]
                
                # Track sandbox path to local path mapping
                sandbox_path = file_info.get("path")
                if sandbox_path:
                    self._sandbox_to_local_paths[sandbox_path] = local_path
                # Also map common sandbox path patterns
                common_sandbox_path = f"/mnt/data/{filename}"
                if common_sandbox_path not in self._sandbox_to_local_paths:
                    self._sandbox_to_local_paths[common_sandbox_path] = local_path
                # Map with sandbox: prefix too
                sandbox_prefixed = f"sandbox:{common_sandbox_path}"
                if sandbox_prefixed not in self._sandbox_to_local_paths:
                    self._sandbox_to_local_paths[sandbox_prefixed] = local_path
                
                await self._messaging.stream_log(
                    "file_stored",
                    f"💾 Stored: {filename} ({len(file_data)} bytes)",
                    agent="Manager",
                )
                
                if mime_type.startswith("image/"):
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

    async def _build_path_mapping(self) -> None:
        """Build mapping from sandbox paths to local file paths."""
        try:
            # Get all stored files from session
            stored_files = self._session_store.list_generated_files(self._session_id)
            
            for file_meta in stored_files:
                filename = file_meta.get("filename", "")
                local_path = file_meta.get("path", "")
                
                if not filename or not local_path:
                    continue
                
                # Map various sandbox path patterns to local path
                # Pattern 1: /mnt/data/filename
                sandbox_path = f"/mnt/data/{filename}"
                self._sandbox_to_local_paths[sandbox_path] = local_path
                
                # Pattern 2: sandbox:/mnt/data/filename
                sandbox_prefixed = f"sandbox:{sandbox_path}"
                self._sandbox_to_local_paths[sandbox_prefixed] = local_path
                
                # Pattern 3: sandbox:/mnt/data/figures/filename (for figures subdirectory)
                # Common for image files
                if filename.endswith((".png", ".jpg", ".jpeg", ".gif", ".svg")):
                    figures_path = f"/mnt/data/figures/{filename}"
                    self._sandbox_to_local_paths[figures_path] = local_path
                    self._sandbox_to_local_paths[f"sandbox:{figures_path}"] = local_path
                
                # Pattern 4: sandbox:/mnt/data/outputs/filename (for outputs subdirectory)
                # Common for data files
                if filename.endswith((".csv", ".json", ".xlsx", ".txt")):
                    outputs_path = f"/mnt/data/outputs/{filename}"
                    self._sandbox_to_local_paths[outputs_path] = local_path
                    self._sandbox_to_local_paths[f"sandbox:{outputs_path}"] = local_path
                
                # Pattern 5: PDF files can be in root or outputs
                if filename.endswith(".pdf"):
                    outputs_path = f"/mnt/data/outputs/{filename}"
                    self._sandbox_to_local_paths[outputs_path] = local_path
                    self._sandbox_to_local_paths[f"sandbox:{outputs_path}"] = local_path
            
            logger.info(f"Built path mapping: {len(self._sandbox_to_local_paths)} paths mapped")
            
        except Exception as e:
            logger.warning(f"Error building path mapping: {e}")

    def _replace_sandbox_paths_in_report(self) -> bool:
        """
        Replace sandbox paths in final report with local file paths.
        
        Returns:
            True if any paths were replaced, False otherwise
        """
        if not self._final_report or not self._sandbox_to_local_paths:
            return False
        
        try:
            import re
            updated_report = self._final_report
            original_report = updated_report
            
            # Sort paths by length (longest first) to handle nested paths correctly
            sorted_paths = sorted(self._sandbox_to_local_paths.items(), key=lambda x: len(x[0]), reverse=True)
            
            for sandbox_path, local_path in sorted_paths:
                # Clean sandbox path (remove sandbox: prefix if present)
                clean_sandbox = sandbox_path.replace("sandbox:", "")
                
                # Escape special regex characters in the path
                escaped_path = re.escape(clean_sandbox)
                
                # Replace various patterns
                patterns = [
                    # Markdown link format: [text](sandbox:/mnt/data/file.pdf)
                    (rf'\[([^\]]+)\]\(sandbox:{escaped_path}\)', 
                     f'[\\1]({local_path})'),
                    # Markdown link format: [text](/mnt/data/file.pdf)
                    (rf'\[([^\]]+)\]\({escaped_path}\)', 
                     f'[\\1]({local_path})'),
                    # Plain sandbox: path (word boundary to avoid partial matches)
                    (rf'sandbox:{escaped_path}(?![a-zA-Z0-9/])', 
                     local_path),
                    # Plain /mnt/data/ path (word boundary to avoid partial matches)
                    (rf'(?<![a-zA-Z0-9/]){escaped_path}(?![a-zA-Z0-9/])', 
                     local_path),
                ]
                
                for pattern, replacement in patterns:
                    updated_report = re.sub(pattern, replacement, updated_report)
            
            # Update final report if changed
            if updated_report != original_report:
                self._final_report = updated_report
                logger.info(f"Replaced sandbox paths with local paths in final report ({len(sorted_paths)} paths mapped)")
                return True
                
            return False
                
        except Exception as e:
            logger.warning(f"Error replacing sandbox paths in report: {e}")
            return False
