"""Messaging service for WebSocket communications."""

from __future__ import annotations

import asyncio
import time
import uuid
from typing import Any, Dict, TYPE_CHECKING

from ..models.schemas import WSMessage

if TYPE_CHECKING:
    from ..websocket.manager import WebSocketManager


class MessagingService:
    """
    Service for handling WebSocket messaging operations.
    
    Provides abstractions for status updates, traces, logs, and chat messages.
    This service is bound to a specific session and run context.
    """

    def __init__(
        self,
        manager: "WebSocketManager",
        session_id: str,
        stage: int,
        run_id: str,
        *,
        traces_enabled: bool = True,
    ) -> None:
        """
        Initialize the messaging service.
        
        Args:
            manager: WebSocket manager instance
            session_id: Current session identifier
            stage: Current stage number
            run_id: Current run identifier
            traces_enabled: Whether to emit trace messages
        """
        self._manager = manager
        self._session_id = session_id
        self._stage = stage
        self._run_id = run_id
        self._traces_enabled = traces_enabled

    def _now_ts(self) -> float:
        """Get current timestamp in milliseconds."""
        return time.time() * 1000

    def _truncate(self, text: str, limit: int = 4000) -> str:
        """Truncate text to a maximum length with ellipsis."""
        if len(text) <= limit:
            return text
        return text[: limit - 3] + "..."

    # -------------------------------------------------------------------------
    # Status Updates
    # -------------------------------------------------------------------------

    async def emit_status(
        self,
        *,
        agent: str = "system",
        status: str,
        label: str | None = None,
        details: str | None = None,
    ) -> None:
        """
        Emit a status update to connected clients.
        
        Args:
            agent: The agent name emitting the status
            status: Status code (e.g., 'thinking', 'done', 'error')
            label: Human-readable status label
            details: Additional status details
        """
        await self._manager.broadcast(
            self._session_id,
            WSMessage(
                type="agent_status",
                agent=agent,
                status=status,
                label=label,
                details=details,
                stage=self._stage,
                run_id=self._run_id,
                ts=self._now_ts(),
            ),
        )

    # -------------------------------------------------------------------------
    # Traces
    # -------------------------------------------------------------------------

    async def emit_trace(
        self,
        *,
        agent: str = "system",
        kind: str,
        title: str | None = None,
        content: str | None = None,
        meta: Dict[str, Any] | None = None,
    ) -> None:
        """
        Emit a trace event for debugging/observability.
        
        Args:
            agent: The agent name emitting the trace
            kind: Trace type (e.g., 'prompt', 'api_request', 'error')
            title: Trace title
            content: Trace content (will be truncated)
            meta: Additional metadata
        """
        if not self._traces_enabled:
            return
        await self._manager.broadcast(
            self._session_id,
            WSMessage(
                type="agent_trace",
                agent=agent,
                trace_id=str(uuid.uuid4()),
                kind=kind,
                title=title,
                content=self._truncate(content) if content else None,
                meta=meta,
                stage=self._stage,
                run_id=self._run_id,
                ts=self._now_ts(),
            ),
        )

    # -------------------------------------------------------------------------
    # Activity Logs
    # -------------------------------------------------------------------------

    async def stream_log(self, action: str, summary: str, agent: str = "system") -> None:
        """
        Send a complete log entry.
        
        Args:
            action: The action being logged
            summary: Summary text for the log entry
            agent: The agent name
        """
        await self._manager.broadcast(
            self._session_id,
            WSMessage(
                type="agent_log",
                agent=agent,
                action=action,
                summary=summary,
                run_id=self._run_id,
                stage=self._stage,
                ts=self._now_ts(),
            ),
        )

    async def log_start(self, action: str, agent: str = "system", *, log_id: str | None = None) -> str:
        """
        Start a streaming log entry.
        
        Args:
            action: The action being logged
            agent: The agent name
            log_id: Optional specific log ID
            
        Returns:
            The log ID for this entry
        """
        lid = log_id or str(uuid.uuid4())
        await self._manager.broadcast(
            self._session_id,
            WSMessage(
                type="agent_log_start",
                log_id=lid,
                agent=agent,
                action=action,
                run_id=self._run_id,
                stage=self._stage,
                ts=self._now_ts(),
            ),
        )
        return lid

    async def log_delta(self, log_id: str, delta: str, agent: str = "system") -> None:
        """
        Send a delta to an ongoing log entry.
        
        Args:
            log_id: The log entry ID
            delta: Text to append
            agent: The agent name
        """
        if not delta:
            return
        await self._manager.broadcast(
            self._session_id,
            WSMessage(
                type="agent_log_delta",
                log_id=log_id,
                agent=agent,
                delta=delta,
                run_id=self._run_id,
                stage=self._stage,
                ts=self._now_ts(),
            ),
        )

    async def log_end(self, log_id: str, agent: str = "system") -> None:
        """
        End a streaming log entry.
        
        Args:
            log_id: The log entry ID
            agent: The agent name
        """
        await self._manager.broadcast(
            self._session_id,
            WSMessage(
                type="agent_log_end",
                log_id=log_id,
                agent=agent,
                run_id=self._run_id,
                stage=self._stage,
                ts=self._now_ts(),
            ),
        )

    # -------------------------------------------------------------------------
    # Chat Messages
    # -------------------------------------------------------------------------

    async def send_chat(self, content: str, sender: str = "assistant") -> None:
        """
        Send a complete chat message.
        
        Args:
            content: Message content
            sender: Message sender identifier
        """
        await self._manager.broadcast(
            self._session_id,
            WSMessage(type="chat_message", sender=sender, content=content),
        )

    async def chat_start(self, sender: str = "assistant", message_id: str | None = None) -> str:
        """
        Start a streaming chat message.
        
        Args:
            sender: Message sender identifier
            message_id: Optional specific message ID
            
        Returns:
            The message ID for this chat
        """
        mid = message_id or str(uuid.uuid4())
        await self._manager.broadcast(
            self._session_id,
            WSMessage(type="chat_start", sender=sender, message_id=mid),
        )
        return mid

    async def chat_delta(self, message_id: str, delta: str, sender: str = "assistant") -> None:
        """
        Send a delta to an ongoing chat message.
        
        Args:
            message_id: The message ID
            delta: Text to append
            sender: Message sender identifier
        """
        if not delta:
            return
        await self._manager.broadcast(
            self._session_id,
            WSMessage(type="chat_delta", sender=sender, message_id=message_id, delta=delta),
        )

    async def chat_end(self, message_id: str, sender: str = "assistant") -> None:
        """
        End a streaming chat message.
        
        Args:
            message_id: The message ID
            sender: Message sender identifier
        """
        await self._manager.broadcast(
            self._session_id,
            WSMessage(type="chat_end", sender=sender, message_id=message_id),
        )

    async def send_chat_stream(
        self,
        content: str,
        sender: str = "assistant",
        *,
        chunk_size: int = 32,
        sleep_s: float = 0.0,
        message_id: str | None = None,
    ) -> str:
        """
        Stream a known string to the client as deltas.
        
        Args:
            content: The full content to stream
            sender: Message sender identifier
            chunk_size: Characters per chunk
            sleep_s: Sleep time between chunks
            message_id: Optional specific message ID
            
        Returns:
            The message ID used for this stream
        """
        mid = await self.chat_start(sender=sender, message_id=message_id)
        step = max(1, int(chunk_size))
        for i in range(0, len(content), step):
            await self.chat_delta(mid, content[i : i + step], sender=sender)
            if sleep_s > 0:
                await asyncio.sleep(sleep_s)
        await self.chat_end(mid, sender=sender)
        return mid

    # -------------------------------------------------------------------------
    # Human-in-the-Loop Interactions
    # -------------------------------------------------------------------------

    async def request_approval(
        self,
        proposal_id: str,
        proposal: str,
        agent: str,
    ) -> "ApprovalResult":
        """
        Request approval from the user for a proposed action.
        
        Args:
            proposal_id: Unique identifier for this proposal
            proposal: Description of the proposed action
            agent: The agent requesting approval
            
        Returns:
            ApprovalResult with approved status and optional instructions
        """
        from ..websocket.manager import ApprovalResult  # Import here to avoid circular
        return await self._manager.request_approval(
            self._session_id,
            proposal_id=proposal_id,
            proposal=proposal,
            agent=agent,
            run_id=self._run_id,
            stage=self._stage,
        )

    async def request_clarification(
        self,
        clarification_id: str,
        question: str,
    ) -> str | None:
        """
        Request clarification from the user.
        
        Args:
            clarification_id: Unique identifier for this clarification
            question: The question to ask the user
            
        Returns:
            The user's answer or None if timed out
        """
        return await self._manager.request_clarification(
            self._session_id,
            clarification_id,
            question,
            run_id=self._run_id,
            stage=self._stage,
        )

    # -------------------------------------------------------------------------
    # File Attachments
    # -------------------------------------------------------------------------

    async def emit_file_attachment(
        self,
        *,
        file_type: str,
        file_name: str,
        mime_type: str,
        file_data: str,
        sender: str = "assistant",
    ) -> None:
        """
        Emit a file attachment to the chat.
        
        Args:
            file_type: Type of file (e.g., 'image', 'pdf', 'file')
            file_name: Name of the file
            mime_type: MIME type of the file
            file_data: Base64-encoded file content
            sender: The sender identifier
        """
        await self._manager.broadcast(
            self._session_id,
            WSMessage(
                type="file_attachment",
                sender=sender,
                file_type=file_type,
                file_name=file_name,
                mime_type=mime_type,
                file_data=file_data,
                stage=self._stage,
                run_id=self._run_id,
                ts=self._now_ts(),
            ),
        )

