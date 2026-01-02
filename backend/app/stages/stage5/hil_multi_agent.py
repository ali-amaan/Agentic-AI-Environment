"""Stage 5: Human-in-the-Loop Multi-Agent System.

This stage extends Stage 4's multi-agent workflow with human guidance checkpoints:
- Manager agent has access to a human_guidance tool for approval/decisions
- Initial execution plan must be approved before running
- Manager mediates all clarifications between specialists and the human
- Parallel delegation remains enabled for concurrent specialist execution
"""

from __future__ import annotations

import asyncio
import json
import logging
import uuid
from typing import TYPE_CHECKING, Any, Dict, List, Optional

from agents import Agent, function_tool
from agents.tool import FunctionTool

from ..stage4.autonomous import Stage4Autonomous
from ..stage4.team_pool import (
    AgentDefinition,
    AgentTool,
    get_agent_by_id,
)
from ...tools.stage3_tools import format_human_guidance_proposal

if TYPE_CHECKING:
    pass

logger = logging.getLogger(__name__)


class Stage5HILMultiAgent(Stage4Autonomous):
    """
    Human-in-the-Loop Multi-Agent System - Sheridan Level 5-7.
    
    Extends Stage 4's autonomous multi-agent workflow with:
    - Manager-only human_guidance tool for approval checkpoints
    - Mandatory initial execution plan approval
    - Manager-mediated clarifications from specialists to human
    - Parallel tool calls for concurrent agent execution (preserved from Stage 4)
    """

    # Retry limit for rejected proposals
    MAX_HUMAN_RETRIES = 3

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

    async def run(self, task: str) -> None:
        """
        Execute the multi-agent workflow with human guidance checkpoints.
        
        Args:
            task: The user's analysis task or query
        """
        logger.info(f"Stage 5 run() called with task: {task[:100]}...")

        await self._messaging.stream_log(
            "stage5_start",
            "🚀 Stage 5 (Human-in-the-Loop Multi-Agent) starting...",
            agent="Manager",
        )

        # Load team selection from session store
        team_ids = self._load_team_selection()
        if not team_ids:
            from ..stage4.team_pool import get_default_team_ids
            team_ids = get_default_team_ids()
            
        from ..stage4.team_pool import get_agents_by_ids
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

        await self._messaging.stream_log(
            "hitl_enabled",
            "🛑 Human-in-the-Loop enabled: Manager will seek approval for key decisions",
            agent="Manager",
        )

        # Build the dataset context
        dataset_context = self._build_dataset_context()

        try:
            # Create agents from team definitions using agents-as-tools pattern
            # This override adds human_guidance tool to Manager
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
                label="Human-guided multi-agent analysis starting...",
            )

            # Run the multi-agent workflow with streaming
            result, was_streamed = await self._execute_workflow(manager_agent, task)
            self._was_streamed = was_streamed
            
            self._final_report = result or "Analysis complete."
            logger.info(f"Stage 5 workflow complete. Output length: {len(result) if result else 0}, was_streamed: {was_streamed}")
            
            # Sync ALL files from container before sending
            await self._sync_container_files()
            
            # If we still don't have container_id but have generated files, try to get it from files
            if not self._container_id and self._generated_files:
                for file_info in self._generated_files:
                    container_id = file_info.get("container_id")
                    if container_id:
                        self._container_id = container_id
                        logger.info(f"Got container_id from generated file: {container_id[:20]}...")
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
            if result and result.strip() and not was_streamed:
                logger.info("Result not streamed, sending as complete message with updated paths")
                await self._messaging.send_chat(
                    content=self._final_report,
                    sender="Manager",
                )
            elif was_streamed:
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
            logger.exception(f"Stage 5 error: {e}")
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
            "stage5_complete",
            f"✅ Stage 5 complete. Generated {len(self._generated_files)} files.",
            agent="Manager",
        )

    def _build_agents_as_tools(
        self, 
        team_definitions: List[AgentDefinition],
        dataset_context: str,
    ) -> Optional[Agent]:
        """
        Build Agent instances using agents-as-tools pattern with human guidance.
        
        Extends Stage 4's implementation by:
        - Adding human_guidance tool to the Manager agent only
        - Updating Manager instructions for HITL protocol
        - Updating specialist instructions to surface clarifications to Manager
        
        Returns the manager agent (or first agent if no manager).
        """
        specialist_agents: Dict[str, Agent] = {}
        agent_tools: List[Any] = []
        
        # First pass: create all specialist (non-manager) agents with updated instructions
        for defn in team_definitions:
            if defn.id == "manager":
                continue
                
            tools = self._get_tools_for_agent(defn)
            
            # Updated specialist instructions for Stage 5 HITL protocol
            specialist_hitl_instructions = """

CLARIFICATION PROTOCOL (Stage 5 Human-in-the-Loop):
If you encounter missing information, ambiguous requirements, or need user input:
1. DO NOT halt or fail - continue with reasonable assumptions where possible
2. Clearly label any assumptions you're making
3. If you absolutely need clarification, include a section in your output:
   
   **CLARIFICATION NEEDED:**
   - [Specific question for the user]
   - [Why this information is critical]
   - [Your suggested default if user doesn't respond]

The Manager will collect your clarification requests and present them to the human user.
Continue your analysis with best-effort assumptions while awaiting clarification."""

            agent = Agent(
                name=defn.display_name,
                instructions=f"""{defn.instructions}

{dataset_context}

IMPORTANT: You are being invoked as a specialist tool by the Manager. 
Complete your assigned task thoroughly and return a clear, structured response.
Your output will be used by the Manager to synthesize the final answer.
{specialist_hitl_instructions}""",
                tools=tools,
                model="gpt-5",
            )
            specialist_agents[defn.id] = agent
            self._agents[defn.id] = agent
            
            # Create stream handler using factory to properly capture specialist values
            def create_stream_handler(spec_name: str, spec_id: str):
                """Factory to create stream handler with captured specialist values."""
                session_id = f"nested-thinking-{spec_id}"
                
                async def handle_nested_stream(event: Any) -> None:
                    """Handle streaming events from nested agent execution."""
                    try:
                        # Use parent class's stream handling logic
                        await self._handle_nested_agent_stream_event(event, spec_name, spec_id, session_id)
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
                on_stream=stream_handler,
            )
            agent_tools.append(agent_tool)
            self._agent_tools[tool_name] = {
                "agent_id": defn.id,
                "agent_name": defn.display_name,
                "tool": agent_tool,
            }
            
            logger.info(f"Created agent tool with streaming: {tool_name} for {defn.display_name}")
        
        # Second pass: create manager with agent tools AND human_guidance tool
        manager_defn = get_agent_by_id("manager")
        has_manager = "manager" in [d.id for d in team_definitions]
        
        if manager_defn and has_manager:
            # Build team roster for manager's instructions
            team_roster = "\n".join([
                f"- **delegate_to_{d.id}**: {d.display_name} ({d.role}) - {d.tool_description or d.personality}"
                for d in team_definitions if d.id != "manager"
            ])
            
            # Create the human_guidance tool for the Manager
            human_guidance_tool = self._create_human_guidance_tool()
            
            # Combine agent tools with human_guidance tool
            manager_tools = agent_tools + [human_guidance_tool]
            
            # Build HITL-specific manager instructions
            hitl_manager_instructions = self._build_hitl_manager_instructions(
                base_instructions=manager_defn.instructions,
                dataset_context=dataset_context,
                team_roster=team_roster,
            )
            
            manager_agent = Agent(
                name=manager_defn.display_name,
                instructions=hitl_manager_instructions,
                tools=manager_tools,
                model="gpt-5",
            )
            self._agents["manager"] = manager_agent
            return manager_agent
            
        elif specialist_agents:
            # No manager - use first specialist as entry point
            # Note: In this case, HITL is not available since only Manager gets human_guidance
            first_defn = next(d for d in team_definitions if d.id != "manager")
            first_agent = specialist_agents[first_defn.id]
            
            # Give first agent access to other agents as tools
            other_tools = [
                self._agent_tools[f"delegate_to_{d.id}"]["tool"]
                for d in team_definitions 
                if d.id != "manager" and d.id != first_defn.id
            ]
            
            if other_tools:
                first_agent = Agent(
                    name=first_defn.display_name,
                    instructions=first_agent.instructions + """

You can also delegate tasks to other team members using their specialist tools.""",
                    tools=self._get_tools_for_agent(first_defn) + other_tools,
                    model="gpt-5",
                )
                self._agents[first_defn.id] = first_agent
            
            logger.warning("Stage 5: No manager in team - human_guidance tool will not be available")
            return first_agent
        
        return None

    def _create_human_guidance_tool(self) -> FunctionTool:
        """
        Create the human_guidance function tool for the Manager.
        
        This tool pauses execution and requests approval from the human user
        via the websocket approval flow.
        """
        # Capture self for use in the closure
        stage_instance = self
        
        @function_tool
        async def human_guidance(
            decision: str,
            options: List[str],
            recommendation: str,
            risk_level: str,
            notes: str = "",
        ) -> str:
            """
            Present the human with 2-4 specific, selectable options for a decision.
            
            The human will SELECT one option, and you must proceed with their choice.
            Each option must be self-contained, specific, and mutually exclusive.
            
            WHEN TO USE THIS TOOL:
            - FIRST: Always call this at the START to propose your execution plan
            - Before major analysis decisions or approach changes
            - When multiple valid approaches exist and user preference matters
            - When making significant assumptions that could affect results
            - When a specialist requests clarification that requires user input
            - Before destructive or irreversible operations
            
            Args:
                decision: A clear question about what needs to be decided. Frame as a question.
                options: 2-4 mutually exclusive, self-contained options. Each must be specific and actionable.
                recommendation: Which option you recommend and why. Format: 'Option N: [reason]'
                risk_level: One of 'low' (reversible), 'medium' (affects direction), 'high' (hard to undo)
                notes: Optional additional context or clarifying questions.
            
            Returns:
                JSON string with the user's decision: {"approved": bool, "instructions": "selected option and any additional instructions"}
            """
            # Generate unique proposal ID
            proposal_id = str(uuid.uuid4())
            
            # Format the proposal using Stage 3's JSON format (compatible with ApprovalCard)
            proposal_args = {
                "decision": decision,
                "options": options,
                "recommendation": recommendation,
                "risk_level": risk_level,
                "notes": notes,
            }
            proposal = format_human_guidance_proposal(proposal_args)
            
            logger.info(f"Stage 5 human_guidance called: proposal_id={proposal_id}, decision={decision[:80]}")
            
            # Emit log about waiting for approval
            await stage_instance._messaging.stream_log(
                "hil_waiting",
                f"⏳ Seeking human guidance: {decision[:80]}...",
                agent="Manager",
            )
            
            # Request approval via the existing websocket approval flow
            approval = await stage_instance._messaging.request_approval(
                proposal_id=proposal_id,
                proposal=proposal,
                agent="Manager",
            )
            
            logger.info(f"Stage 5 human_guidance resolved: approved={approval.approved}, has_instructions={bool(approval.instructions)}")
            
            # Log the result
            status_emoji = "✅" if approval.approved else "❌"
            await stage_instance._messaging.stream_log(
                "hil_response",
                f"{status_emoji} Human response: {'Approved' if approval.approved else 'Rejected'}",
                agent="Manager",
            )
            
            # Return result to the agent
            result = {
                "approved": approval.approved,
                "instructions": approval.instructions or "",
            }
            return json.dumps(result)
        
        return human_guidance

    def _build_hitl_manager_instructions(
        self,
        base_instructions: str,
        dataset_context: str,
        team_roster: str,
    ) -> str:
        """
        Build the Manager's instructions with HITL protocol requirements.
        """
        # Extract file ID for explicit inclusion in instructions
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
        
        return f"""{base_instructions}

{dataset_context}
{file_id_section}
═══════════════════════════════════════════════════════════════
HUMAN-IN-THE-LOOP PROTOCOL (MANDATORY)
═══════════════════════════════════════════════════════════════

You have a `human_guidance` tool that you MUST use to get approval from the human user.

**STEP 1 - MANDATORY FIRST ACTION:**
Before doing ANY work, you MUST call `human_guidance` to propose your execution plan.
Present 2-4 plan options that describe:
- Which team members you will use
- In what order and for what tasks
- Key milestones and deliverables
- Estimated approach/methodology

Example first call:
```
human_guidance(
    decision="What execution approach should I take for this analysis?",
    options=[
        "Option A: Quick analysis - Analyst only, focus on key metrics, 2-3 visualizations",
        "Option B: Comprehensive analysis - Analyst + Data Scientist, full statistical analysis with ML insights",
        "Option C: Research-focused - Researcher + Analyst, gather external context first, then analyze",
        "Option D: Visual storytelling - Analyst + Graphic Artist, prioritize compelling visualizations"
    ],
    recommendation="Option B: Provides thorough analysis with both statistical and ML perspectives",
    risk_level="medium",
    notes="All options will produce actionable insights, but depth and focus vary."
)
```

**WHEN TO CALL human_guidance:**
✓ ALWAYS at the start - propose your execution plan (MANDATORY)
✓ Before major methodology changes
✓ When specialists report CLARIFICATION NEEDED
✓ Before making significant assumptions
✓ When multiple valid approaches exist
✓ Before any potentially irreversible operations

**HOW TO FORMAT human_guidance calls:**
1. "decision" - A clear, specific QUESTION (not a statement)
2. "options" - EXACTLY 2-4 mutually exclusive, actionable choices
3. "recommendation" - Your suggested option with reasoning
4. "risk_level" - "low" / "medium" / "high"
5. "notes" - Optional context or clarifications

**HANDLING REJECTIONS:**
If the user rejects your proposal:
- Read their instructions carefully
- Revise your approach based on feedback
- Call human_guidance again with updated options
- Maximum {self.MAX_HUMAN_RETRIES} revision attempts before proceeding with best effort

**HANDLING SPECIALIST CLARIFICATIONS:**
When a specialist returns output containing "CLARIFICATION NEEDED":
1. Extract the clarification question
2. Call human_guidance to ask the user
3. Relay the answer back to the specialist in your next delegation

═══════════════════════════════════════════════════════════════
YOUR SPECIALIST AGENT TOOLS
═══════════════════════════════════════════════════════════════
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

EXAMPLE WORKFLOW (after plan approval):
1. Call human_guidance with execution plan options (MANDATORY FIRST)
2. Upon approval: "delegate_to_researcher" with "Find market data on X"
3. "delegate_to_analyst" with "Analyze the sales trends in the dataset. The dataset is available in your Code Interpreter container. {f"File ID: {self.context.openai_file_id}. " if self.context.openai_file_id else ""}Use pandas to load and analyze it."
4. If specialist asks for clarification: call human_guidance to ask user
5. Synthesize research + analysis into strategic recommendations
6. Present final response to the user

Always provide a final, comprehensive response to the user after coordinating specialists."""

    async def _handle_nested_agent_stream_event(
        self,
        event: Any,
        spec_name: str,
        spec_id: str,
        session_id: str,
    ) -> None:
        """
        Handle streaming events from nested agent execution.
        
        This is a helper that extracts and forwards relevant events from nested agents.
        Reuses Stage 4's stream handling logic.
        """
        try:
            # Extract event data - event structure varies, try multiple access patterns
            stream_event = None
            
            if hasattr(event, "event"):
                stream_event = event.event
            elif isinstance(event, dict):
                stream_event = event.get("event")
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
            
            # Handle run_item_stream_event for tool calls and reasoning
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
                
                # Forward tool calls from nested agent
                if event_name == "tool_called" or item_type == "tool_call_item":
                    raw = None
                    if hasattr(item, "raw_item"):
                        raw = item.raw_item
                    elif isinstance(item, dict):
                        raw = item.get("raw_item")
                    
                    tool_name = (
                        getattr(raw, "name", None)
                        or (raw.get("name") if isinstance(raw, dict) else None)
                        or getattr(raw, "type", None)
                        or (raw.get("type") if isinstance(raw, dict) else None)
                        or getattr(item, "name", None)
                        or "unknown_tool"
                    )
                    
                    tool_name = self._normalize_tool_name(str(tool_name))
                    
                    await self._messaging.stream_log(
                        "tool_call",
                        f"🔧 {spec_name} calling: {tool_name}",
                        agent=spec_name,
                    )
                    
                    await self._messaging.emit_trace(
                        agent=spec_name,
                        kind="tool_call",
                        title=f"Tool: {tool_name}",
                        content=None,
                        meta={
                            "tool": tool_name,
                            "stage": 5,
                            "agent": spec_name,
                            "is_nested_agent": True,
                        },
                    )
                    
                    # Extract container_id if present
                    try:
                        raw_dump = None
                        if hasattr(raw, "model_dump"):
                            raw_dump = raw.model_dump()
                        elif hasattr(raw, "__dict__"):
                            raw_dump = {k: v for k, v in raw.__dict__.items() if not k.startswith("_")}
                        elif isinstance(raw, dict):
                            raw_dump = raw
                        
                        if raw_dump:
                            container_id = raw_dump.get("container_id")
                            if container_id:
                                self._track_container_id(container_id)
                    except Exception:
                        pass
                
                # Forward tool output from nested agent
                elif event_name == "tool_output" or item_type == "tool_call_output_item":
                    raw = None
                    if hasattr(item, "raw_item"):
                        raw = item.raw_item
                    elif isinstance(item, dict):
                        raw = item.get("raw_item")
                    
                    # Process tool output (handles image generation, etc.)
                    original_agent_name = self._current_agent_name
                    try:
                        self._current_agent_name = spec_name
                        await self._process_tool_output(raw)
                    finally:
                        self._current_agent_name = original_agent_name
                
                # Forward reasoning from nested agent
                elif event_name == "reasoning_item_created" or item_type == "reasoning_item":
                    reasoning_content = self._extract_reasoning_content(item)
                    if reasoning_content:
                        await self._messaging.emit_trace(
                            agent=spec_name,
                            kind="thinking",
                            title=f"{spec_name} reasoning",
                            content=reasoning_content,
                            meta={
                                "stage": 5,
                                "agent": spec_name,
                                "is_reasoning": True,
                                "is_nested_agent": True,
                                "session_id": session_id,
                            },
                        )
        except Exception as e:
            logger.warning(f"Error in nested agent stream handler: {e}", exc_info=True)
