import os
from functools import lru_cache
from pathlib import Path
from dotenv import load_dotenv
from pydantic import BaseModel
from distutils.util import strtobool

# Ensure .env is loaded even when uvicorn is started from the repo root.
ROOT_DIR = Path(__file__).resolve().parents[1]
load_dotenv(ROOT_DIR / ".env")


class Settings(BaseModel):
    openai_api_key: str | None = os.getenv("OPENAI_API_KEY")
    # Stage 1 is intended to run on GPT-5 by default; can be overridden via env.
    openai_model: str = os.getenv("OPENAI_MODEL", "gpt-5")
    # Optional GPT-5 tuning knobs for the Responses API.
    # Examples: minimal|low|medium|high (depends on model support).
    openai_reasoning_effort: str = os.getenv("OPENAI_REASONING_EFFORT", "high")
    # Examples: low|medium|high (depends on model support).
    openai_verbosity: str = os.getenv("OPENAI_VERBOSITY", "high")
    # App-level automatic summarization of the response for the logs panel.
    # Note: the live Responses API endpoint currently rejects a top-level `summary` parameter
    # (HTTP 400 unknown_parameter), so we implement summaries as a follow-up call.
    openai_summary: str = os.getenv("OPENAI_SUMMARY", "auto")
    session_dir: str = os.getenv("SESSION_DIR", "./backend/sessions")
    dataset_dir: str = os.getenv("DATASET_DIR", "./backend/datasets")
    log_level: str = os.getenv("LOG_LEVEL", "INFO")
    # Traces (prompt + API metadata) enabled by default; can be disabled via env.
    enable_agent_traces: bool = bool(strtobool(os.getenv("ENABLE_AGENT_TRACES", "1")))
    # Graphiti MCP knowledge graph integration (Stage 2)
    graphiti_mcp_url: str = os.getenv("GRAPHITI_MCP_URL", "http://localhost:4000/mcp/")
    graphiti_enabled: bool = bool(strtobool(os.getenv("GRAPHITI_ENABLED", "1")))
    # Neo4j direct connection (for frontend graph visualizer)
    neo4j_uri: str = os.getenv("NEO4J_URI", "bolt://localhost:7687")
    neo4j_user: str = os.getenv("NEO4J_USER", "neo4j")
    neo4j_password: str = os.getenv("NEO4J_PASSWORD", "")


@lru_cache
def get_settings() -> Settings:
    return Settings()


