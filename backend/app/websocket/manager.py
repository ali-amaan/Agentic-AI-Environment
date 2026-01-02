import asyncio
import json
import logging
import time
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Set, Tuple
from fastapi import WebSocket
from ..models.schemas import WSMessage

logger = logging.getLogger(__name__)

# Buffer configuration
MESSAGE_BUFFER_MAX_SIZE = 1000  # Max messages per session
MESSAGE_BUFFER_TTL_SECONDS = 300  # 5 minutes TTL for stale buffers


@dataclass
class ApprovalResult:
    """Result of an approval request."""
    approved: bool
    instructions: Optional[str] = None


@dataclass
class RunStatus:
    """Status of an active run."""
    run_id: str
    stage: int
    status: str  # "running", "complete", "error"
    started_at: float = field(default_factory=time.time)
    completed_at: Optional[float] = None


@dataclass
class BufferedMessage:
    """A buffered message with timestamp."""
    message: WSMessage
    timestamp: float = field(default_factory=time.time)


class WebSocketManager:
    """Manage WebSocket connections and interaction primitives."""

    def __init__(self) -> None:
        self.active_connections: Dict[str, Set[WebSocket]] = {}
        self.pending_approvals: Dict[str, asyncio.Future] = {}
        self.pending_clarifications: Dict[str, asyncio.Future] = {}
        # Message buffering for disconnected clients
        self._message_buffers: Dict[str, List[BufferedMessage]] = {}
        # Run status tracking per session
        self._run_status: Dict[str, RunStatus] = {}

    async def connect(self, session_id: str, websocket: WebSocket) -> None:
        """Accept connection and replay any buffered messages."""
        await websocket.accept()
        self.active_connections.setdefault(session_id, set()).add(websocket)
        
        # Replay buffered messages to the newly connected client
        await self._replay_buffer(session_id, websocket)

    async def _replay_buffer(self, session_id: str, websocket: WebSocket) -> None:
        """Replay buffered messages to a reconnected client."""
        if session_id not in self._message_buffers:
            return
        
        buffer = self._message_buffers.pop(session_id)
        if not buffer:
            return
        
        # Filter out stale messages (older than TTL)
        now = time.time()
        valid_messages = [
            bm for bm in buffer 
            if (now - bm.timestamp) < MESSAGE_BUFFER_TTL_SECONDS
        ]
        
        if valid_messages:
            logger.info(f"Replaying {len(valid_messages)} buffered messages for session {session_id[:8]}...")
            for buffered in valid_messages:
                try:
                    await websocket.send_text(buffered.message.model_dump_json())
                except Exception as e:
                    logger.warning(f"Failed to replay buffered message: {e}")
                    break

    def disconnect(self, session_id: str, websocket: WebSocket) -> None:
        if session_id in self.active_connections:
            self.active_connections[session_id].discard(websocket)
            if not self.active_connections[session_id]:
                self.active_connections.pop(session_id, None)

    async def send_personal(self, websocket: WebSocket, message: WSMessage) -> None:
        await websocket.send_text(message.model_dump_json())

    def _buffer_message(self, session_id: str, message: WSMessage) -> None:
        """Buffer a message for a disconnected session."""
        if session_id not in self._message_buffers:
            self._message_buffers[session_id] = []
        
        buffer = self._message_buffers[session_id]
        
        # Enforce max buffer size (drop oldest messages)
        if len(buffer) >= MESSAGE_BUFFER_MAX_SIZE:
            buffer.pop(0)
        
        buffer.append(BufferedMessage(message=message))
        logger.debug(f"Buffered message for session {session_id[:8]}... (buffer size: {len(buffer)})")

    async def broadcast(self, session_id: str, message: WSMessage) -> None:
        """Broadcast message to all connections, or buffer if disconnected."""
        # Check if there are active connections
        connections = self.active_connections.get(session_id, set())
        
        if not connections:
            # No active connections - buffer the message
            self._buffer_message(session_id, message)
            return
        
        data = message.model_dump()
        text = json.dumps(data)
        for connection in list(connections):
            try:
                await connection.send_text(text)
            except Exception:
                self.disconnect(session_id, connection)

    # -------------------------------------------------------------------------
    # Run Status Tracking
    # -------------------------------------------------------------------------

    def set_run_status(
        self, 
        session_id: str, 
        run_id: str, 
        stage: int, 
        status: str,
    ) -> None:
        """Update the run status for a session."""
        if status in ("complete", "error"):
            # Mark completion time
            existing = self._run_status.get(session_id)
            if existing and existing.run_id == run_id:
                existing.status = status
                existing.completed_at = time.time()
            else:
                self._run_status[session_id] = RunStatus(
                    run_id=run_id,
                    stage=stage,
                    status=status,
                    completed_at=time.time(),
                )
        else:
            self._run_status[session_id] = RunStatus(
                run_id=run_id,
                stage=stage,
                status=status,
            )
        logger.debug(f"Run status updated for session {session_id[:8]}...: {status}")

    def get_run_status(self, session_id: str) -> Optional[RunStatus]:
        """Get the current run status for a session."""
        return self._run_status.get(session_id)

    def clear_run_status(self, session_id: str) -> None:
        """Clear run status for a session."""
        self._run_status.pop(session_id, None)

    def cleanup_stale_buffers(self) -> int:
        """Clean up stale message buffers. Returns number of buffers cleaned."""
        now = time.time()
        stale_sessions = []
        
        for session_id, buffer in self._message_buffers.items():
            if buffer:
                # Check if oldest message is stale
                oldest = buffer[0].timestamp
                if (now - oldest) > MESSAGE_BUFFER_TTL_SECONDS:
                    stale_sessions.append(session_id)
            else:
                stale_sessions.append(session_id)
        
        for session_id in stale_sessions:
            self._message_buffers.pop(session_id, None)
        
        return len(stale_sessions)

    async def request_approval(
        self,
        session_id: str,
        proposal_id: str,
        proposal: str,
        agent: str,
        *,
        run_id: str | None = None,
        stage: int | None = None,
    ) -> ApprovalResult:
        """
        Request approval from the user for a proposed action.
        
        Returns:
            ApprovalResult with approved status and optional instructions
        """
        import logging
        logger = logging.getLogger(__name__)
        
        future: asyncio.Future[Tuple[bool, Optional[str]]] = asyncio.get_running_loop().create_future()
        self.pending_approvals[proposal_id] = future
        
        logger.info(f"Approval requested: {proposal_id} for session {session_id}")
        
        # Log to agent activity
        await self.broadcast(
            session_id,
            WSMessage(
                type="agent_log",
                agent=agent,
                action="hil_waiting",
                summary=f"⏳ Awaiting human approval (ID: {proposal_id[:8]}...)",
                run_id=run_id,
                stage=stage,
            ),
        )
        
        await self.broadcast(
            session_id,
            WSMessage(
                type="agent_status",
                agent=agent,
                status="waiting_approval",
                label="Awaiting approval",
                run_id=run_id,
                stage=stage,
            ),
        )
        logger.info(f"Broadcasting approval_request with id={proposal_id}")
        await self.broadcast(
            session_id,
            WSMessage(type="approval_request", id=proposal_id, proposal=proposal, agent=agent),
        )
        logger.info(f"Approval request sent, now waiting for response...")
        try:
            result = await asyncio.wait_for(future, timeout=600)  # Increased to 10 min
            approved, instructions = result
            logger.info(f"Approval resolved: {proposal_id} approved={approved}")
            status_label = "Approved - Executing" if approved else "Rejected - Revising"
            status_code = "running" if approved else "running"
            await self.broadcast(
                session_id,
                WSMessage(
                    type="agent_status",
                    agent=agent,
                    status=status_code,
                    label=status_label,
                    run_id=run_id,
                    stage=stage,
                ),
            )
            return ApprovalResult(approved=approved, instructions=instructions)
        except asyncio.TimeoutError:
            logger.warning(f"Approval timed out: {proposal_id}")
            await self.broadcast(
                session_id,
                WSMessage(
                    type="agent_log",
                    agent=agent,
                    action="hil_timeout",
                    summary=f"⏰ Approval timed out after 10 minutes (ID: {proposal_id[:8]}...)",
                    run_id=run_id,
                    stage=stage,
                ),
            )
            await self.broadcast(
                session_id,
                WSMessage(
                    type="agent_status",
                    agent=agent,
                    status="error",
                    label="Approval timed out",
                    run_id=run_id,
                    stage=stage,
                ),
            )
            return ApprovalResult(approved=False, instructions=None)
        finally:
            self.pending_approvals.pop(proposal_id, None)

    def resolve_approval(
        self, 
        proposal_id: str, 
        approved: bool,
        instructions: Optional[str] = None,
    ) -> None:
        """
        Resolve a pending approval request.
        
        Args:
            proposal_id: The proposal ID to resolve
            approved: Whether the action was approved
            instructions: Optional user instructions with the approval
        """
        import logging
        logger = logging.getLogger(__name__)
        
        future = self.pending_approvals.get(proposal_id)
        if future and not future.done():
            logger.info(f"Resolving approval {proposal_id}: approved={approved}, has_instructions={bool(instructions)}")
            future.set_result((approved, instructions))
        else:
            logger.warning(f"No pending approval found for {proposal_id} or already resolved")

    async def request_clarification(
        self,
        session_id: str,
        clarification_id: str,
        question: str,
        *,
        run_id: str | None = None,
        stage: int | None = None,
    ) -> str | None:
        future = asyncio.get_running_loop().create_future()
        self.pending_clarifications[clarification_id] = future
        await self.broadcast(
            session_id,
            WSMessage(
                type="agent_status",
                agent="system",
                status="waiting_user",
                label="Waiting for user clarification",
                run_id=run_id,
                stage=stage,
            ),
        )
        await self.broadcast(
            session_id,
            WSMessage(type="clarification_request", id=clarification_id, question=question),
        )
        try:
            answer = await asyncio.wait_for(future, timeout=300)
            await self.broadcast(
                session_id,
                WSMessage(
                    type="agent_status",
                    agent="system",
                    status="done",
                    label="Clarification received",
                    run_id=run_id,
                    stage=stage,
                ),
            )
            return answer
        except asyncio.TimeoutError:
            await self.broadcast(
                session_id,
                WSMessage(
                    type="agent_status",
                    agent="system",
                    status="error",
                    label="Clarification timed out",
                    run_id=run_id,
                    stage=stage,
                ),
            )
            return None
        finally:
            self.pending_clarifications.pop(clarification_id, None)

    def resolve_clarification(self, clarification_id: str, answer: str) -> None:
        future = self.pending_clarifications.get(clarification_id)
        if future and not future.done():
            future.set_result(answer)
