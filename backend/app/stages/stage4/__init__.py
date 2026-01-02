"""Stage 4: Fully Autonomous Multi-Agent - Sheridan Level 8-10."""

from .autonomous import Stage4Autonomous
from .team_pool import (
    AgentDefinition,
    AgentTool,
    AGENT_POOL,
    get_agent_pool,
    get_agent_by_id,
    get_agents_by_ids,
    get_default_team_ids,
)

__all__ = [
    "Stage4Autonomous",
    "AgentDefinition",
    "AgentTool",
    "AGENT_POOL",
    "get_agent_pool",
    "get_agent_by_id",
    "get_agents_by_ids",
    "get_default_team_ids",
]

