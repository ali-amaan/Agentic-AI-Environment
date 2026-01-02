from __future__ import annotations
import logging
import uuid
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from .config import get_settings
from .sessions.store import SessionStore
from .models.schemas import DatasetPayload, WSMessage, ChatTitlePayload
from .tools.analysis_tools import suggest_tasks, suggest_tasks_ai, generate_chat_title_ai
from .websocket.manager import WebSocketManager
from .websocket.handlers import websocket_handler
from .datasets import DatasetStore
from .integrations.neo4j_client import get_neo4j_client, close_neo4j_client, Neo4jClientError
from .core.container_keepalive import get_global_keepalive
from .core.container_polling import get_global_polling


settings = get_settings()
logger = logging.getLogger(__name__)
app = FastAPI(title="Agentic Autonomy Demo", version="0.1.0")
manager = WebSocketManager()
session_store = SessionStore()
dataset_store = DatasetStore()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health() -> dict:
    return {"status": "ok"}


@app.get("/debug/openai")
async def debug_openai() -> dict:
    """Confirm OpenAI config is loaded (does not expose the full secret)."""
    key = settings.openai_api_key or ""
    masked = (key[:7] + "…" + key[-4:]) if len(key) >= 12 else ("set" if key else "missing")
    try:
        import openai as _openai  # type: ignore
        version = getattr(_openai, "__version__", "unknown")
    except Exception:
        version = "unknown"
    # We call the Responses API via direct HTTP (per the API reference), so SDK support is not required.
    responses_supported = True
    return {
        "has_api_key": bool(settings.openai_api_key),
        "api_key_masked": masked,
        "model": settings.openai_model,
        "openai_sdk_version": version,
        "responses_api_supported": responses_supported,
        "reasoning_effort": getattr(settings, "openai_reasoning_effort", None),
        "verbosity": getattr(settings, "openai_verbosity", None),
        "summary": getattr(settings, "openai_summary", None),
    }


@app.on_event("startup")
async def _startup_log() -> None:
    logger.info(
        "Startup config: has_openai_api_key=%s openai_model=%s session_dir=%s",
        bool(settings.openai_api_key),
        settings.openai_model,
        settings.session_dir,
    )
    
    # Start container services
    if settings.openai_api_key:
        # Initialize and start polling service
        polling = get_global_polling(settings.openai_api_key, session_store)
        await polling.start()
        logger.info("Container file polling service started")
        
        # Initialize keep-alive service and connect to polling
        keepalive = get_global_keepalive(settings.openai_api_key)
        keepalive.set_polling_service(polling)
        await keepalive.start()
        
        # Restore containers from all existing sessions
        from pathlib import Path
        session_dir = Path(settings.session_dir)
        if session_dir.exists():
            restored_count = 0
            for session_path in session_dir.iterdir():
                if session_path.is_dir():
                    session_id = session_path.name
                    container_ids = session_store.load_container_ids(session_id)
                    for container_id in container_ids:
                        keepalive.add_container(session_id, container_id)
                        restored_count += 1
            if restored_count > 0:
                logger.info(f"Restored {restored_count} container(s) from existing sessions")
        
        logger.info("Container keep-alive service started")


@app.post("/session/{session_id}/dataset")
async def upload_dataset(session_id: str, payload: DatasetPayload) -> dict:
    session_store.save_dataset(session_id, payload.content, payload.openai_file_id)
    return {"status": "saved", "session_id": session_id}


@app.get("/session/{session_id}/suggested_tasks")
async def get_suggested_tasks(session_id: str, ai: bool = True, stage: int | None = None) -> dict:
    """Get suggested analysis tasks. Use ai=true for LLM-powered suggestions. Stage parameter (1-5) incorporates stage capabilities."""
    data = session_store.load_dataset(session_id)
    if not data:
        return {"tasks": []}
    if ai:
        # Validate stage if provided
        if stage is not None and (stage < 1 or stage > 5):
            stage = None
        tasks = await suggest_tasks_ai(data, stage=stage)
    else:
        tasks = suggest_tasks(data)
    return {"tasks": tasks}


@app.post("/session/{session_id}/chat_title")
async def get_chat_title(session_id: str, payload: ChatTitlePayload) -> dict:
    """Generate an AI-powered chat title based on the user's first task."""
    if not payload.task or not payload.task.strip():
        return {"title": "Analysis Session"}
    title = await generate_chat_title_ai(payload.task.strip())
    return {"title": title}


@app.websocket("/ws/{session_id}")
async def websocket_endpoint(websocket: WebSocket, session_id: str) -> None:
    try:
        await websocket_handler(session_id, websocket, manager, session_store)
    except WebSocketDisconnect:
        manager.disconnect(session_id, websocket)


@app.post("/session/new")
async def new_session() -> dict:
    sid = str(uuid.uuid4())
    session_store.ensure_session(sid)
    return {"session_id": sid}


@app.delete("/session/{session_id}")
async def delete_session(session_id: str) -> dict:
    """Delete a session and all its data."""
    # Clean up containers before deleting session
    if settings.openai_api_key:
        keepalive = get_global_keepalive(settings.openai_api_key)
        await keepalive.cleanup_session_containers(session_id)
    
    deleted = session_store.delete_session(session_id)
    if deleted:
        return {"status": "deleted", "session_id": session_id}
    return {"status": "not_found", "session_id": session_id}


@app.post("/session/{session_id}/reset")
async def reset_session(session_id: str) -> dict:
    """Reset a session by deleting it and creating a new one with the same ID."""
    # Clean up containers before resetting session
    if settings.openai_api_key:
        keepalive = get_global_keepalive(settings.openai_api_key)
        await keepalive.cleanup_session_containers(session_id)
    
    session_store.delete_session(session_id)
    session_store.ensure_session(session_id)
    return {"status": "reset", "session_id": session_id}


@app.get("/session/{session_id}/run-status")
async def get_run_status(session_id: str) -> dict:
    """
    Get the current run status for a session.
    
    Used by clients to sync state after WebSocket reconnection.
    """
    run_status = manager.get_run_status(session_id)
    if run_status:
        return {
            "has_active_run": True,
            "run_id": run_status.run_id,
            "stage": run_status.stage,
            "status": run_status.status,
            "started_at": run_status.started_at,
            "completed_at": run_status.completed_at,
        }
    return {"has_active_run": False}


# -------------------------------
# Global dataset datastore routes
# -------------------------------
@app.get("/datasets")
async def list_datasets() -> dict:
    return {"datasets": dataset_store.list_datasets()}


@app.post("/datasets")
async def upload_global_dataset(
    file: UploadFile = File(...),
    name: str | None = Form(default=None),
    description: str | None = Form(default=None),
) -> dict:
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")
    metadata = await dataset_store.save_dataset(
        content=content,
        filename=file.filename or "dataset",
        content_type=file.content_type,
        name=name,
        description=description,
    )
    return {"dataset": metadata}


@app.get("/datasets/{dataset_id}/preview")
async def preview_dataset(dataset_id: str) -> dict:
    return dataset_store.get_preview(dataset_id)


@app.get("/datasets/{dataset_id}/text")
async def dataset_as_text(dataset_id: str) -> dict:
    return {"content": dataset_store.export_as_csv_text(dataset_id)}


@app.get("/datasets/{dataset_id}/download")
async def download_dataset(dataset_id: str) -> FileResponse:
    path = dataset_store.get_download_path(dataset_id)
    return FileResponse(path, filename=path.name)


@app.delete("/datasets/{dataset_id}")
async def delete_dataset(dataset_id: str) -> dict:
    dataset_store.delete_dataset(dataset_id)
    return {"status": "deleted", "dataset_id": dataset_id}


@app.post("/datasets/{dataset_id}/upload-to-openai")
async def upload_dataset_to_openai(dataset_id: str) -> dict:
    """Upload an existing dataset to OpenAI and update its metadata with the file ID."""
    result = await dataset_store.upload_existing_to_openai(dataset_id)
    return result


# -------------------------------
# Generated Files (Code Interpreter output)
# -------------------------------
@app.get("/session/{session_id}/files")
async def list_session_files(session_id: str) -> dict:
    """List all generated files for a session."""
    files = session_store.list_generated_files(session_id)
    return {"files": files}


@app.get("/session/{session_id}/files/{file_id}")
async def get_session_file_meta(session_id: str, file_id: str) -> dict:
    """Get metadata for a specific generated file."""
    metadata = session_store.get_generated_file(session_id, file_id)
    if not metadata:
        raise HTTPException(status_code=404, detail="File not found")
    return metadata


@app.get("/session/{session_id}/files/{file_id}/download")
async def download_session_file(session_id: str, file_id: str) -> FileResponse:
    """Download a generated file."""
    from fastapi.responses import Response
    
    metadata = session_store.get_generated_file(session_id, file_id)
    if not metadata:
        raise HTTPException(status_code=404, detail="File not found")
    
    content = session_store.get_generated_file_content(session_id, file_id)
    if not content:
        raise HTTPException(status_code=404, detail="File content not found")
    
    filename = metadata.get("filename", "download")
    mime_type = metadata.get("mime_type", "application/octet-stream")
    
    return Response(
        content=content,
        media_type=mime_type,
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Content-Length": str(len(content)),
        }
    )


# -------------------------------
# Knowledge Graph Visualization API
# -------------------------------
@app.get("/api/graph/status")
async def get_graph_status() -> dict:
    """Check if the knowledge graph has any data.
    
    Returns:
        {"has_data": bool, "error": str | None}
    """
    try:
        client = get_neo4j_client(
            uri=settings.neo4j_uri,
            user=settings.neo4j_user,
            password=settings.neo4j_password,
        )
        has_data = await client.check_has_data()
        return {"has_data": has_data, "error": None}
    except Neo4jClientError as e:
        logger.warning(f"Neo4j connection error: {e}")
        return {"has_data": False, "error": str(e)}
    except Exception as e:
        logger.error(f"Unexpected error checking graph status: {e}")
        return {"has_data": False, "error": "Connection failed"}


@app.get("/api/graph/data")
async def get_graph_data(limit: int = 150) -> dict:
    """Get knowledge graph data for visualization.
    
    Queries Neo4j for nodes and relationships, returning them in a format
    suitable for the @neo4j-nvl/react visualization component.
    
    Args:
        limit: Maximum number of relationships to return (default: 150)
        
    Returns:
        {"nodes": [...], "relationships": [...], "error": str | None}
    """
    try:
        client = get_neo4j_client(
            uri=settings.neo4j_uri,
            user=settings.neo4j_user,
            password=settings.neo4j_password,
        )
        data = await client.query_graph(limit=limit)
        return {
            "nodes": data.get("nodes", []),
            "relationships": data.get("relationships", []),
            "error": None,
        }
    except Neo4jClientError as e:
        logger.warning(f"Neo4j query error: {e}")
        return {"nodes": [], "relationships": [], "error": str(e)}
    except Exception as e:
        logger.error(f"Unexpected error querying graph: {e}")
        return {"nodes": [], "relationships": [], "error": "Query failed"}


@app.post("/api/graph/clear")
async def clear_graph() -> dict:
    """Clear all data from the knowledge graph.
    
    WARNING: This is a destructive operation that cannot be undone.
    
    Returns:
        {"success": bool, "error": str | None}
    """
    try:
        client = get_neo4j_client(
            uri=settings.neo4j_uri,
            user=settings.neo4j_user,
            password=settings.neo4j_password,
        )
        await client.clear_all_data()
        return {"success": True, "error": None}
    except Neo4jClientError as e:
        logger.warning(f"Neo4j clear error: {e}")
        return {"success": False, "error": str(e)}
    except Exception as e:
        logger.error(f"Unexpected error clearing graph: {e}")
        return {"success": False, "error": "Clear operation failed"}


# -------------------------------
# Agent Pool API (Stage 4 Multi-Agent)
# -------------------------------
@app.get("/api/agents/pool")
async def get_agent_pool() -> dict:
    """Get the pool of available agents for team selection.
    
    Returns:
        {"agents": [...], "default_team_ids": [...]}
    """
    from .stages.stage4.team_pool import get_agent_pool as get_pool, get_default_team_ids
    
    pool = get_pool()
    return {
        "agents": [agent.to_dict() for agent in pool],
        "default_team_ids": get_default_team_ids(),
    }


@app.get("/session/{session_id}/team")
async def get_session_team(session_id: str) -> dict:
    """Get the current team selection for a session.
    
    Returns:
        {"selected_agent_ids": [...], "updated_at": str | None}
    """
    from .stages.stage4.team_pool import get_default_team_ids
    
    selection = session_store.load_team_selection(session_id)
    if selection:
        return selection
    return {
        "selected_agent_ids": get_default_team_ids(),
        "updated_at": None,
    }


@app.post("/session/{session_id}/team")
async def set_session_team(session_id: str, payload: dict) -> dict:
    """Set the team selection for a session.
    
    Args:
        payload: {"selected_agent_ids": [...]}
        
    Returns:
        {"status": "saved", "selection": {...}}
    """
    selected_agent_ids = payload.get("selected_agent_ids", [])
    if not isinstance(selected_agent_ids, list):
        raise HTTPException(status_code=400, detail="selected_agent_ids must be a list")
    
    selection = session_store.save_team_selection(session_id, selected_agent_ids)
    return {"status": "saved", "selection": selection}


@app.on_event("shutdown")
async def _shutdown_neo4j() -> None:
    """Close Neo4j connection on shutdown."""
    await close_neo4j_client()
    
    # Stop container services
    if settings.openai_api_key:
        # Stop polling service
        polling = get_global_polling(settings.openai_api_key, session_store)
        await polling.stop()
        logger.info("Container file polling service stopped")
        
        # Stop keep-alive service
        keepalive = get_global_keepalive(settings.openai_api_key)
        await keepalive.stop()
        logger.info("Container keep-alive service stopped")


