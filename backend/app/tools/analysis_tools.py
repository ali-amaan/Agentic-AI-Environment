from __future__ import annotations
import json
import httpx
from typing import List, Optional
from .data_tools import dataset_overview
from ..config import get_settings


def get_stage_capabilities(stage: int) -> dict:
    """Get capabilities and limitations for a given stage."""
    capabilities_map = {
        1: {
            "name": "Reactive Chatbot",
            "capabilities": [
                "Answer questions about your data",
                "Provide general analysis suggestions",
                "Explain concepts and methodologies",
                "Generate simple summaries",
            ],
            "limitations": [
                "No code execution capability",
                "Cannot search the web",
                "No memory between messages",
                "Limited to text responses",
            ],
        },
        2: {
            "name": "Single Agent",
            "capabilities": [
                "Run Python code on your dataset",
                "Generate charts and visualizations",
                "Search for domain knowledge",
                "Build queryable knowledge graphs (optional)",
                "Perform statistical analysis",
                "Create data transformations",
            ],
            "limitations": [],
        },
        3: {
            "name": "HIL Multi-Agent",
            "capabilities": [
                "Run Python code on your dataset",
                "Generate charts and visualizations",
                "Search for domain knowledge",
                "Store and query knowledge graph",
                "Human approval for key actions",
                "Transparent reasoning trails",
            ],
            "limitations": [],
        },
        4: {
            "name": "Autonomous Multi-Agent",
            "capabilities": [
                "Fully autonomous operation",
                "Self-improving analysis",
                "Quality assurance loops",
                "Complex multi-step workflows",
                "Comprehensive reports",
            ],
            "limitations": [],
        },
        5: {
            "name": "HIL Multi-Agent System",
            "capabilities": [
                "Multi-agent collaboration",
                "Human approval workflows",
                "Specialized agent roles",
                "Group chat updates",
                "Transparent decision-making",
            ],
            "limitations": [],
        },
    }
    return capabilities_map.get(stage, capabilities_map[1])


def suggest_tasks(dataset_text: str) -> List[str]:
    """Fast rule-based suggestions as fallback."""
    overview = dataset_overview(dataset_text)
    cols = overview["columns"]
    tasks: List[str] = [
        "Summarize key themes from text fields",
        "Compute basic descriptive statistics",
        "Identify sentiment distribution if text is present",
    ]
    if any("rating" in c.lower() for c in cols):
        tasks.append("Analyze ratings distribution and top drivers")
    if len(cols) > 5:
        tasks.append("Reduce dimensionality and highlight top factors")
    return tasks[:5]


async def suggest_tasks_ai(dataset_text: str, stage: Optional[int] = None) -> List[str]:
    """
    Use LLM to generate short, contextual analysis suggestions based on dataset preview.
    Takes into account the current stage's capabilities and limitations.
    Falls back to rule-based suggestions on error.
    """
    settings = get_settings()
    if not settings.openai_api_key:
        return suggest_tasks(dataset_text)

    # Get a quick overview of the dataset
    overview = dataset_overview(dataset_text)
    cols = overview["columns"]
    dtypes = overview["dtypes"]
    preview = overview["preview"][:3]  # First 3 rows
    row_count = overview["rows"]

    # Build a concise dataset summary for the prompt
    dataset_summary = f"""Dataset: {row_count} rows, {len(cols)} columns
Columns: {', '.join(cols[:15])}{'...' if len(cols) > 15 else ''}
Types: {json.dumps({k: v for k, v in list(dtypes.items())[:10]}, indent=None)}
Sample row: {json.dumps(preview[0] if preview else {}, indent=None, default=str)[:500]}"""

    # Get stage capabilities if stage is provided
    stage_info = ""
    if stage:
        stage_caps = get_stage_capabilities(stage)
        capabilities = ", ".join(stage_caps["capabilities"])
        limitations = ", ".join(stage_caps["limitations"]) if stage_caps["limitations"] else "None"
        stage_info = f"""
Current Stage: {stage_caps['name']} (Stage {stage})
Available Capabilities: {capabilities}
Limitations: {limitations}

IMPORTANT: Only suggest tasks that can be accomplished with the current stage's capabilities.
Do NOT suggest tasks that require capabilities this stage doesn't have."""

    prompt = f"""Analyze this dataset and suggest 5 short analysis tasks a data analyst should perform.

{dataset_summary}{stage_info}

Rules:
- Each suggestion must be under 8 words
- Be specific to this dataset's columns and content
- Focus on actionable insights
- No generic suggestions
- Only suggest tasks that match the current stage's capabilities

Respond with ONLY a JSON array of 5 strings, no explanation:"""

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.post(
                "https://api.openai.com/v1/chat/completions",
                headers={
                    "Authorization": f"Bearer {settings.openai_api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": "gpt-4o-mini",  # Fast model for quick suggestions
                    "messages": [{"role": "user", "content": prompt}],
                    "temperature": 0.7,
                    "max_tokens": 200,
                },
            )
            response.raise_for_status()
            data = response.json()
            content = data["choices"][0]["message"]["content"].strip()
            # Parse JSON array from response
            # Handle potential markdown code blocks
            if content.startswith("```"):
                content = content.split("```")[1]
                if content.startswith("json"):
                    content = content[4:]
            suggestions = json.loads(content)
            if isinstance(suggestions, list) and len(suggestions) > 0:
                return [str(s)[:60] for s in suggestions[:6]]  # Cap length and count
    except Exception:
        pass  # Fall back to rule-based

    return suggest_tasks(dataset_text)


async def generate_chat_title_ai(task: str) -> str:
    """
    Use LLM to generate a short, contextual chat title based on the user's first task.
    Falls back to a generic title on error.
    """
    settings = get_settings()
    if not settings.openai_api_key:
        return "Analysis Session"

    prompt = f"""Generate a short, descriptive title for a data analysis chat session based on this user request:

"{task}"

Rules:
- Title must be 3-6 words maximum
- Be specific to what the user wants to analyze
- Use title case
- No punctuation at the end
- No quotes around the title

Respond with ONLY the title, nothing else:"""

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            response = await client.post(
                "https://api.openai.com/v1/chat/completions",
                headers={
                    "Authorization": f"Bearer {settings.openai_api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": "gpt-4o-mini",
                    "messages": [{"role": "user", "content": prompt}],
                    "temperature": 0.7,
                    "max_tokens": 30,
                },
            )
            response.raise_for_status()
            data = response.json()
            title = data["choices"][0]["message"]["content"].strip()
            # Clean up any quotes or extra punctuation
            title = title.strip('"\'').rstrip('.')
            if title and len(title) <= 60:
                return title
    except Exception:
        pass

    return "Analysis Session"


async def suggest_followups_ai(
    dataset_text: str,
    last_task: str,
    last_response: str,
    stage: Optional[int] = None,
) -> List[str]:
    """
    Generate follow-up suggestions based on the completed analysis.
    Uses chat history context to suggest next logical steps.
    Takes into account the current stage's capabilities and limitations.
    """
    settings = get_settings()
    if not settings.openai_api_key:
        return []

    # Get dataset context
    overview = dataset_overview(dataset_text)
    cols = overview["columns"]

    # Truncate response to avoid token limits
    response_summary = last_response[:1500] if len(last_response) > 1500 else last_response

    # Get stage capabilities if stage is provided
    stage_info = ""
    if stage:
        stage_caps = get_stage_capabilities(stage)
        capabilities = ", ".join(stage_caps["capabilities"])
        limitations = ", ".join(stage_caps["limitations"]) if stage_caps["limitations"] else "None"
        stage_info = f"""

Current Stage: {stage_caps['name']} (Stage {stage})
Available Capabilities: {capabilities}
Limitations: {limitations}

IMPORTANT: Only suggest follow-up tasks that can be accomplished with the current stage's capabilities.
Do NOT suggest tasks that require capabilities this stage doesn't have."""

    prompt = f"""Based on this completed data analysis, suggest 4 short follow-up questions or tasks.

Dataset columns: {', '.join(cols[:12])}{'...' if len(cols) > 12 else ''}

User asked: {last_task}

Analysis result (summary):
{response_summary}{stage_info}

Rules:
- Each suggestion must be under 8 words
- Build on the insights from this analysis
- Suggest deeper dives, comparisons, or related analyses
- Be specific and actionable
- No generic suggestions
- Only suggest tasks that match the current stage's capabilities

Respond with ONLY a JSON array of 4 strings:"""

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            response = await client.post(
                "https://api.openai.com/v1/chat/completions",
                headers={
                    "Authorization": f"Bearer {settings.openai_api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": "gpt-4o-mini",
                    "messages": [{"role": "user", "content": prompt}],
                    "temperature": 0.7,
                    "max_tokens": 150,
                },
            )
            response.raise_for_status()
            data = response.json()
            content = data["choices"][0]["message"]["content"].strip()
            # Handle markdown code blocks
            if content.startswith("```"):
                content = content.split("```")[1]
                if content.startswith("json"):
                    content = content[4:]
            suggestions = json.loads(content)
            if isinstance(suggestions, list) and len(suggestions) > 0:
                return [str(s)[:60] for s in suggestions[:5]]
    except Exception:
        pass

    return []


