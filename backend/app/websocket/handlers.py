"""WebSocket message handlers.

This module handles incoming WebSocket messages and dispatches them
to appropriate stage implementations.
"""

from __future__ import annotations

import asyncio
import json
import logging
import uuid
from fastapi import WebSocket, WebSocketDisconnect

from ..models.schemas import WSMessage, StartStagePayload
from ..sessions.store import SessionStore
from ..stages import create_stage, is_valid_stage
from ..tools.analysis_tools import suggest_followups_ai
from .manager import WebSocketManager

logger = logging.getLogger(__name__)

# Ping interval in seconds (25s to stay under typical 30s proxy timeouts)
PING_INTERVAL = 25


async def _ping_task(websocket: WebSocket, session_id: str) -> None:
    """
    Send periodic ping messages to keep the WebSocket connection alive.
    
    This prevents connection timeouts from browsers, proxies, and load balancers
    during long-running agent operations.
    """
    try:
        while True:
            await asyncio.sleep(PING_INTERVAL)
            try:
                # Send a JSON ping message that the client can optionally respond to
                await websocket.send_text('{"type":"ping","ts":' + str(int(asyncio.get_event_loop().time() * 1000)) + '}')
            except Exception:
                # Connection closed, exit the ping task
                break
    except asyncio.CancelledError:
        pass


async def websocket_handler(
    session_id: str,
    websocket: WebSocket,
    manager: WebSocketManager,
    session_store: SessionStore,
) -> None:
    """
    Main WebSocket connection handler.
    
    Manages the WebSocket connection lifecycle and routes incoming
    messages to appropriate handlers.
    
    Args:
        session_id: Current session identifier
        websocket: The WebSocket connection
        manager: WebSocket manager instance
        session_store: Session store instance
    """
    await manager.connect(session_id, websocket)
    
    # Start ping task to keep connection alive
    ping_task = asyncio.create_task(_ping_task(websocket, session_id))
    
    try:
        await manager.send_personal(
            websocket,
            WSMessage(type="chat_message", sender="system", content="Connected to Agentic AI Environment."),
        )
        
        # Send current run status if any (for reconnecting clients)
        run_status = manager.get_run_status(session_id)
        if run_status:
            await manager.send_personal(
                websocket,
                WSMessage(
                    type="run_status_sync",
                    run_id=run_status.run_id,
                    stage=run_status.stage,
                    status=run_status.status,
                ),
            )
        
        while True:
            data = await websocket.receive_text()
            payload = json.loads(data)
            msg_type = payload.get("type")
            
            # Handle pong response (client heartbeat acknowledgment)
            if msg_type == "pong":
                continue  # Just a heartbeat response, no action needed
            
            logger.debug(f"[WS] Received message type: {msg_type}")

            if msg_type == "chat_message":
                content = payload.get("content", "")
                await manager.broadcast(
                    session_id,
                    WSMessage(type="agent_log", agent="system", action="user_message", summary=content[:500]),
                )
            elif msg_type == "start_stage":
                start = StartStagePayload(
                    stage=payload["stage"], 
                    task=payload["task"],
                    reasoning_effort=payload.get("reasoning_effort"),
                    group_id=payload.get("group_id"),
                    max_turns=payload.get("max_turns"),
                )
                # Run stage in background so we can keep receiving messages (like approval_response)
                asyncio.create_task(dispatch_stage(session_id, start, manager, session_store))
                logger.info(f"[WS] Stage {start.stage} dispatched as background task (reasoning_effort={start.reasoning_effort}, max_turns={start.max_turns})")
            elif msg_type == "approval_response":
                proposal_id = payload["id"]
                approved = payload.get("approved", False)
                instructions = payload.get("instructions")
                logger.info(f"========================================")
                logger.info(f"APPROVAL RESPONSE RECEIVED")
                logger.info(f"  proposal_id: {proposal_id}")
                logger.info(f"  approved: {approved}")
                logger.info(f"  has_instructions: {bool(instructions)}")
                logger.info(f"  pending_approvals: {list(manager.pending_approvals.keys())}")
                logger.info(f"========================================")
                manager.resolve_approval(proposal_id, approved, instructions)
                logger.info(f"After resolve - pending_approvals: {list(manager.pending_approvals.keys())}")
            elif msg_type == "clarification_response":
                manager.resolve_clarification(payload["id"], payload.get("answer", ""))
            elif msg_type == "set_team":
                # Handle team selection update
                selected_agent_ids = payload.get("selected_agent_ids", [])
                if isinstance(selected_agent_ids, list):
                    session_store.save_team_selection(session_id, selected_agent_ids)
                    # Broadcast acknowledgment
                    from ..stages.stage4.team_pool import get_agents_by_ids
                    selected_agents = get_agents_by_ids(selected_agent_ids)
                    team_names = ", ".join(a.display_name for a in selected_agents) if selected_agents else "None"
                    await manager.broadcast(
                        session_id,
                        WSMessage(
                            type="agent_log",
                            agent="system",
                            action="team_updated",
                            summary=f"👥 Team updated: {team_names}",
                        ),
                    )
                    logger.info(f"[WS] Team selection updated for session {session_id}: {selected_agent_ids}")
                else:
                    await manager.send_personal(
                        websocket,
                        WSMessage(type="error", message="Invalid selected_agent_ids format"),
                    )
            else:
                await manager.send_personal(
                    websocket, WSMessage(type="error", message=f"Unsupported message type: {msg_type}")
                )
    except WebSocketDisconnect:
        logger.info(f"[WS] Client disconnected from session {session_id[:8]}...")
    except Exception as exc:
        logger.error(f"[WS] Error in session {session_id[:8]}...: {exc}")
        await manager.broadcast(session_id, WSMessage(type="error", message=str(exc)))
    finally:
        # Cancel the ping task
        ping_task.cancel()
        try:
            await ping_task
        except asyncio.CancelledError:
            pass
        manager.disconnect(session_id, websocket)


async def dispatch_stage(
    session_id: str,
    start: StartStagePayload,
    manager: WebSocketManager,
    session_store: SessionStore,
) -> None:
    """
    Dispatch and execute a stage based on the request payload.
    
    Creates the appropriate stage instance using the registry and
    executes its workflow.
    
    Args:
        session_id: Current session identifier
        start: The start stage payload with stage number and task
        manager: WebSocket manager instance
        session_store: Session store instance
    """
    run_id = str(uuid.uuid4())
    
    # Load dataset if available (stages can now run without a dataset)
    dataset = session_store.load_dataset(session_id) or ""

    # Validate stage number
    if not is_valid_stage(start.stage):
        await manager.broadcast(
            session_id,
            WSMessage(type="error", message="Unknown stage selected."),
        )
        return

    # Load OpenAI file ID if available
    openai_file_id = session_store.load_openai_file_id(session_id)

    # Create stage instance using the factory
    stage = create_stage(
        start.stage,
        session_id=session_id,
        dataset_text=dataset,
        manager=manager,
        session_store=session_store,
        run_id=run_id,
        openai_file_id=openai_file_id,
        reasoning_effort=start.reasoning_effort,
        group_id=start.group_id,
        max_turns=start.max_turns,
    )

    if stage is None:
        await manager.broadcast(
            session_id,
            WSMessage(type="error", message="Failed to create stage instance."),
        )
        return

    # Track run status and notify stage is starting
    manager.set_run_status(session_id, run_id, start.stage, "running")
    await manager.broadcast(
        session_id,
        WSMessage(
            type="agent_status",
            agent="system",
            status="running",
            label=f"Stage {start.stage} running",
            stage=start.stage,
            run_id=run_id,
        ),
    )

    try:
        # Execute stage workflow
        await stage.run(task=start.task)
        
        # Track completion
        manager.set_run_status(session_id, run_id, start.stage, "complete")
    except Exception as e:
        # Track error
        manager.set_run_status(session_id, run_id, start.stage, "error")
        logger.error(f"Stage {start.stage} failed: {e}")
        await manager.broadcast(
            session_id,
            WSMessage(type="error", message=f"Stage failed: {str(e)[:200]}"),
        )
        return

    # Notify stage completion
    await manager.broadcast(
        session_id,
        WSMessage(type="stage_complete", run_id=run_id, stage=start.stage),
    )

    # Generate follow-up suggestions (best effort, non-blocking)
    await _generate_followup_suggestions(
        session_id=session_id,
        manager=manager,
        dataset=dataset,
        task=start.task,
        final_response=stage.final_report,
        stage=start.stage,
    )


async def _generate_followup_suggestions(
    session_id: str,
    manager: WebSocketManager,
    dataset: str,
    task: str,
    final_response: str,
    stage: int,
) -> None:
    """
    Generate follow-up task suggestions based on completed analysis.
    
    This runs as a best-effort background operation and does not
    block the stage completion response.
    
    Args:
        session_id: Current session identifier
        manager: WebSocket manager instance
        dataset: Raw dataset content
        task: The completed task
        final_response: The stage's final response
        stage: The stage number (1-5) to incorporate capabilities
    """
    try:
        if final_response and dataset:
            followups = await suggest_followups_ai(
                dataset_text=dataset,
                last_task=task,
                last_response=final_response,
                stage=stage,
            )
            if followups:
                await manager.broadcast(
                    session_id,
                    WSMessage(type="suggested_tasks", tasks=followups),
                )
    except Exception:
        pass  # Don't fail the stage if follow-up generation fails
