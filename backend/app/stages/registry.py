"""Stage registry for dynamic stage instantiation.

This module provides a factory pattern for creating stage instances,
enabling clean separation between stage implementations and the
dispatch logic that uses them.
"""

from __future__ import annotations

from typing import Dict, Type, TYPE_CHECKING

from ..core import StageContext, StageProtocol
from .stage1 import Stage1Reactive
from .stage2 import Stage2HILSingle
from .stage3 import Stage3HILMulti
from .stage4 import Stage4Autonomous
from .stage5 import Stage5HILMultiAgent

if TYPE_CHECKING:
    from ..sessions.store import SessionStore
    from ..websocket.manager import WebSocketManager


# Registry mapping stage numbers to their implementation classes
STAGE_REGISTRY: Dict[int, Type[StageProtocol]] = {
    1: Stage1Reactive,
    2: Stage2HILSingle,
    3: Stage3HILMulti,
    4: Stage4Autonomous,
    5: Stage5HILMultiAgent,
}


def get_stage_class(stage_number: int) -> Type[StageProtocol] | None:
    """
    Get the stage implementation class for a given stage number.
    
    Args:
        stage_number: The stage number (1-5)
        
    Returns:
        The stage class or None if not found
    """
    return STAGE_REGISTRY.get(stage_number)


def create_stage(
    stage_number: int,
    *,
    session_id: str,
    dataset_text: str,
    manager: "WebSocketManager",
    session_store: "SessionStore",
    run_id: str,
    openai_file_id: str | None = None,
    reasoning_effort: str | None = None,
    group_id: str | None = None,
    max_turns: int | None = None,
) -> StageProtocol | None:
    """
    Factory function to create a stage instance.
    
    This is the primary entry point for stage instantiation. It handles
    the creation of the StageContext and the stage instance itself.
    
    Args:
        stage_number: The stage number (1-5)
        session_id: Current session identifier
        dataset_text: Raw dataset content
        manager: WebSocket manager instance
        session_store: Session store instance
        run_id: Unique run identifier
        openai_file_id: OpenAI file ID if dataset was uploaded to OpenAI
        reasoning_effort: Per-request reasoning effort ("low", "medium", "high")
        group_id: Graphiti KG namespace; defaults to session_id if None
        max_turns: Maximum conversation turns for multi-agent stages
        
    Returns:
        A configured stage instance or None if stage not found
    """
    stage_class = get_stage_class(stage_number)
    if stage_class is None:
        return None

    context = StageContext(
        session_id=session_id,
        dataset_text=dataset_text,
        manager=manager,
        session_store=session_store,
        stage=stage_number,
        run_id=run_id,
        openai_file_id=openai_file_id,
        reasoning_effort=reasoning_effort,
        group_id=group_id,
        max_turns=max_turns,
    )

    return stage_class(context)


def list_available_stages() -> list[int]:
    """
    Get a list of available stage numbers.
    
    Returns:
        Sorted list of stage numbers
    """
    return sorted(STAGE_REGISTRY.keys())


def is_valid_stage(stage_number: int) -> bool:
    """
    Check if a stage number is valid.
    
    Args:
        stage_number: The stage number to check
        
    Returns:
        True if the stage exists, False otherwise
    """
    return stage_number in STAGE_REGISTRY

