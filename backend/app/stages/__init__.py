"""Stage implementations package.

This package contains independent stage implementations, each representing
a different level of agent autonomy based on the Sheridan scale:

- Stage 1 (Reactive): Stateless reactive chatbot (Level 1)
- Stage 2 (Single Agent with Tools): Autonomous agent with Code Interpreter & Web Search (Level 5-6)
- Stage 3 (HIL Multi): Manager-led multi-agent with clarifications (Level 5-6)
- Stage 4 (Autonomous): Fully autonomous multi-agent system (Level 8-10) - Placeholder
- Stage 5 (HIL Multi-Agent): Human-in-the-loop multi-agent system (Level 5-7)

Each stage is self-contained and uses the core services layer for
LLM, messaging, and data operations.
"""

from .stage1 import Stage1Reactive
from .stage2 import Stage2HILSingle
from .stage3 import Stage3HILMulti
from .stage4 import Stage4Autonomous
from .stage5 import Stage5HILMultiAgent
from .registry import (
    STAGE_REGISTRY,
    create_stage,
    get_stage_class,
    is_valid_stage,
    list_available_stages,
)

__all__ = [
    # Stage implementations
    "Stage1Reactive",
    "Stage2HILSingle",
    "Stage3HILMulti",
    "Stage4Autonomous",
    "Stage5HILMultiAgent",
    # Registry functions
    "STAGE_REGISTRY",
    "create_stage",
    "get_stage_class",
    "is_valid_stage",
    "list_available_stages",
]
