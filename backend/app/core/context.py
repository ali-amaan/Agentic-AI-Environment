"""Stage execution context for dependency injection."""

from __future__ import annotations

import uuid
from dataclasses import dataclass, field
from typing import TYPE_CHECKING, Any, Dict

from ..config import get_settings

if TYPE_CHECKING:
    from ..sessions.store import SessionStore
    from ..websocket.manager import WebSocketManager


@dataclass
class StageContext:
    """
    Immutable context object passed to stage implementations.
    
    Contains all dependencies and session data needed for stage execution.
    This enables clean dependency injection and makes stages testable.
    """

    session_id: str
    dataset_text: str
    manager: "WebSocketManager"
    session_store: "SessionStore"
    stage: int
    run_id: str = field(default_factory=lambda: str(uuid.uuid4()))
    openai_file_id: str | None = None
    reasoning_effort: str | None = None  # "low", "medium", "high" or None (use default)
    group_id: str | None = None  # Graphiti KG namespace; defaults to session_id if None
    max_turns: int | None = None  # Maximum conversation turns for multi-agent stages

    def __post_init__(self) -> None:
        """Initialize derived attributes after dataclass initialization."""
        self._settings = get_settings()

    @property
    def settings(self) -> Any:
        """Access application settings."""
        return self._settings

    @property
    def api_key(self) -> str | None:
        """Get the OpenAI API key from settings."""
        return self._settings.openai_api_key

    @property
    def model(self) -> str:
        """Get the OpenAI model name from settings."""
        return self._settings.openai_model

    @property
    def traces_enabled(self) -> bool:
        """Check if agent traces are enabled."""
        return bool(self._settings.enable_agent_traces)

    @property
    def effective_reasoning_effort(self) -> str:
        """Get the effective reasoning effort (per-request or default from settings)."""
        if self.reasoning_effort:
            return self.reasoning_effort
        return self._settings.openai_reasoning_effort

    @property
    def effective_group_id(self) -> str:
        """Get the effective group_id (explicit or fallback to session_id)."""
        return self.group_id or self.session_id

    @property
    def effective_max_turns(self) -> int:
        """Get the effective max_turns (explicit or default of 25), clamped to 1-100."""
        default_max_turns = 25
        if self.max_turns is None:
            return default_max_turns
        # Clamp to reasonable bounds
        return max(1, min(100, self.max_turns))

    def to_dict(self) -> Dict[str, Any]:
        """Convert context to a dictionary for logging/debugging."""
        return {
            "session_id": self.session_id,
            "stage": self.stage,
            "run_id": self.run_id,
            "has_dataset": bool(self.dataset_text),
            "traces_enabled": self.traces_enabled,
            "reasoning_effort": self.effective_reasoning_effort,
            "group_id": self.effective_group_id,
            "max_turns": self.effective_max_turns,
        }

