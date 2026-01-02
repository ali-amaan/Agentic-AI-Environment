"""Tool definitions for Stage 3 Human-Guidance agent."""

from __future__ import annotations

from typing import Any, Dict, List, Optional

# Import from stage2_tools to maintain a single source of truth for Graphiti schemas
from .stage2_tools import (
    get_code_interpreter_tool,
    get_web_search_tool,
    get_graphiti_tools,
    is_graphiti_tool,
    GRAPHITI_TOOL_NAMES,
)

# Re-export for convenience
__all__ = [
    "human_guidance_tool_schema",
    "tool_schemas_stage3",
    "format_human_guidance_proposal",
    "get_graphiti_tools",
    "is_graphiti_tool",
    "GRAPHITI_TOOL_NAMES",
]


def human_guidance_tool_schema() -> Dict[str, Any]:
    """
    Human Guidance tool schema.

    The model uses this function tool to pause and ask the user to approve or
    reject a critical decision. The function is executed client-side by the
    orchestration code (not OpenAI).
    """
    return {
        "type": "function",
        "name": "human_guidance",
        "description": (
            "Present the human with 2-4 specific, selectable options for a decision. "
            "The human will SELECT one option, and you must proceed with their choice. "
            "Each option must be self-contained, specific, and mutually exclusive. "
            "Use before: analysis approach decisions, data transformations, chart types, web searches."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "decision": {
                    "type": "string",
                    "description": "A clear question about what needs to be decided. Frame as a question, not a statement.",
                },
                "options": {
                    "type": "array",
                    "minItems": 2,
                    "maxItems": 4,
                    "items": {"type": "string"},
                    "description": (
                        "2-4 mutually exclusive, self-contained options. "
                        "Each option should be specific and actionable. "
                        "Format: 'Option description with specific parameters/values'. "
                        "The human will select exactly one."
                    ),
                },
                "recommendation": {
                    "type": "string",
                    "description": "Which option you recommend and a one-sentence reason why. Format: 'Option N: [reason]'",
                },
                "risk_level": {
                    "type": "string",
                    "enum": ["low", "medium", "high"],
                    "description": "low=reversible/exploratory, medium=affects direction, high=hard to undo",
                },
                "notes": {
                    "type": "string",
                    "description": "Optional: additional context, clarifying questions, or default values if user doesn't specify.",
                },
            },
            "required": ["decision", "options", "recommendation", "risk_level"],
        },
    }


def tool_schemas_stage3(
    container_id: Optional[str] = None,
    file_ids: Optional[List[str]] = None,
    web_search_location: Optional[Dict[str, str]] = None,
    web_search_domains: Optional[List[str]] = None,
    web_search_live: bool = True,
    include_graphiti: bool = False,
) -> List[Dict[str, Any]]:
    """
    Stage 3 tool bundle: Code Interpreter + Web Search + Human Guidance + Graphiti (optional).
    
    Args:
        container_id: Optional container ID for code interpreter.
        file_ids: Optional list of file IDs to include in the container.
        web_search_location: Optional user location for web search.
        web_search_domains: Optional list of allowed domains for web search.
        web_search_live: Whether to use live web access (default True).
        include_graphiti: Whether to include Graphiti KG tools (default False).
    """
    tools = [
        get_code_interpreter_tool(container_id, file_ids),
        get_web_search_tool(
            user_location=web_search_location,
            allowed_domains=web_search_domains,
            external_web_access=web_search_live,
        ),
        human_guidance_tool_schema(),
    ]
    
    if include_graphiti:
        tools.extend(get_graphiti_tools())
    
    return tools


def format_human_guidance_proposal(args: Dict[str, Any]) -> str:
    """
    Format a Human Guidance request for the ApprovalCard.
    
    Returns a JSON string that can be parsed by the frontend
    for structured rendering.
    """
    import json
    
    return json.dumps({
        "type": "human_guidance",
        "decision": args.get("decision", ""),
        "options": args.get("options", []) or [],
        "recommendation": args.get("recommendation", ""),
        "risk_level": args.get("risk_level", "medium"),
        "notes": args.get("notes", ""),
    })
