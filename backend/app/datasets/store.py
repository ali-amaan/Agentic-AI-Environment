from __future__ import annotations

import json
import shutil
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

import httpx
import pandas as pd
from fastapi import HTTPException

from ..config import get_settings
from ..tools import data_tools


async def upload_to_openai(content: bytes, filename: str, api_key: str) -> Optional[str]:
    """
    Upload a file to OpenAI's Files API.
    
    Args:
        content: File content as bytes
        filename: Name for the file
        api_key: OpenAI API key
        
    Returns:
        File ID if successful, None otherwise
    """
    if not api_key:
        return None
        
    url = "https://api.openai.com/v1/files"
    headers = {
        "Authorization": f"Bearer {api_key}",
    }
    
    # Determine content type based on filename
    suffix = Path(filename).suffix.lower()
    if suffix in {".csv", ".txt"}:
        content_type = "text/csv"
    elif suffix == ".json":
        content_type = "application/json"
    else:
        content_type = "application/octet-stream"
    
    try:
        async with httpx.AsyncClient(timeout=120.0) as client:
            files = {
                "file": (filename, content, content_type),
                "purpose": (None, "user_data"),
            }
            response = await client.post(url, headers=headers, files=files)
            if response.status_code in (200, 201):
                data = response.json()
                return data.get("id")
            return None
    except Exception:
        return None


class DatasetStore:
    """Persist uploaded datasets globally with metadata and previews."""

    def __init__(self) -> None:
        self.settings = get_settings()
        self.base_dir = Path(self.settings.dataset_dir)
        self.base_dir.mkdir(parents=True, exist_ok=True)

    def _dataset_dir(self, dataset_id: str) -> Path:
        return self.base_dir / dataset_id

    def _metadata_path(self, dataset_id: str) -> Path:
        return self._dataset_dir(dataset_id) / "metadata.json"

    def _source_path(self, dataset_id: str, ext: str) -> Path:
        return self._dataset_dir(dataset_id) / f"source{ext}"

    def _now(self) -> str:
        return datetime.now(timezone.utc).isoformat()

    def _read_metadata(self, dataset_id: str) -> Dict[str, Any]:
        meta_path = self._metadata_path(dataset_id)
        if not meta_path.exists():
            raise HTTPException(status_code=404, detail="Dataset not found")
        return json.loads(meta_path.read_text(encoding="utf-8"))

    def _write_metadata(self, dataset_id: str, metadata: Dict[str, Any]) -> None:
        meta_path = self._metadata_path(dataset_id)
        meta_path.write_text(json.dumps(metadata, indent=2), encoding="utf-8")

    def _read_dataframe(self, source_path: Path) -> pd.DataFrame:
        suffix = source_path.suffix.lower()
        try:
            if suffix in {".csv", ".txt"}:
                return data_tools.load_dataframe(source_path.read_text(encoding="utf-8"))
            if suffix in {".json"}:
                return pd.read_json(source_path)
            if suffix in {".xlsx"}:
                return pd.read_excel(source_path)
        except Exception as exc:  # pragma: no cover - defensive guard
            raise HTTPException(status_code=400, detail=f"Failed to read dataset: {exc}") from exc
        raise HTTPException(status_code=400, detail="Unsupported dataset format")

    async def save_dataset(
        self,
        *,
        content: bytes,
        filename: str,
        content_type: Optional[str],
        name: Optional[str] = None,
        description: Optional[str] = None,
    ) -> Dict[str, Any]:
        dataset_id = str(uuid.uuid4())
        suffix = Path(filename).suffix.lower() or ".bin"
        dataset_dir = self._dataset_dir(dataset_id)
        dataset_dir.mkdir(parents=True, exist_ok=True)

        source_path = self._source_path(dataset_id, suffix)
        source_path.write_bytes(content)

        stats: Dict[str, Any] = {}
        try:
            df = self._read_dataframe(source_path)
            stats = {
                "row_count": int(len(df)),
                "column_count": int(len(df.columns)),
                "columns": [str(c) for c in df.columns],
            }
        except HTTPException:
            stats = {}

        # Upload to OpenAI Files API
        openai_file_id: Optional[str] = None
        api_key = self.settings.openai_api_key
        if api_key:
            openai_file_id = await upload_to_openai(content, filename, api_key)

        size_bytes = len(content)
        created_at = self._now()
        metadata = {
            "id": dataset_id,
            "name": name or Path(filename).stem or "Dataset",
            "description": description or "",
            "filename": filename,
            "content_type": content_type or "application/octet-stream",
            "size_bytes": size_bytes,
            "created_at": created_at,
            "updated_at": created_at,
            "openai_file_id": openai_file_id,
            **stats,
        }
        self._write_metadata(dataset_id, metadata)
        return metadata

    def list_datasets(self) -> List[Dict[str, Any]]:
        datasets: List[Dict[str, Any]] = []
        for meta_file in self.base_dir.glob("*/metadata.json"):
            try:
                datasets.append(json.loads(meta_file.read_text(encoding="utf-8")))
            except Exception:
                continue
        # Sort newest first
        return sorted(datasets, key=lambda d: d.get("created_at", ""), reverse=True)

    def get_preview(self, dataset_id: str, limit: int = 50) -> Dict[str, Any]:
        metadata = self._read_metadata(dataset_id)
        dataset_dir = self._dataset_dir(dataset_id)
        source_files = list(dataset_dir.glob("source.*"))
        if not source_files:
            raise HTTPException(status_code=404, detail="Dataset file missing")
        df = self._read_dataframe(source_files[0])
        preview_df = df.head(limit)
        return {
            "metadata": metadata,
            "columns": [str(c) for c in preview_df.columns],
            "rows": preview_df.to_dict(orient="records"),
            "row_count": int(len(df)),
            "column_count": int(len(df.columns)),
        }

    def export_as_csv_text(self, dataset_id: str) -> str:
        dataset_dir = self._dataset_dir(dataset_id)
        source_files = list(dataset_dir.glob("source.*"))
        if not source_files:
            raise HTTPException(status_code=404, detail="Dataset file missing")
        df = self._read_dataframe(source_files[0])
        return df.to_csv(index=False)

    def get_download_path(self, dataset_id: str) -> Path:
        dataset_dir = self._dataset_dir(dataset_id)
        source_files = list(dataset_dir.glob("source.*"))
        if not source_files:
            raise HTTPException(status_code=404, detail="Dataset file missing")
        return source_files[0]

    def delete_dataset(self, dataset_id: str) -> None:
        dataset_dir = self._dataset_dir(dataset_id)
        if not dataset_dir.exists():
            raise HTTPException(status_code=404, detail="Dataset not found")
        shutil.rmtree(dataset_dir, ignore_errors=True)

    async def upload_existing_to_openai(self, dataset_id: str) -> Dict[str, Any]:
        """
        Upload an existing dataset to OpenAI and update its metadata.
        
        Use this to migrate datasets that were created before OpenAI upload was added.
        """
        metadata = self._read_metadata(dataset_id)
        
        # Check if already uploaded
        if metadata.get("openai_file_id"):
            return {
                "status": "already_uploaded",
                "dataset_id": dataset_id,
                "openai_file_id": metadata["openai_file_id"],
            }
        
        # Get the source file
        dataset_dir = self._dataset_dir(dataset_id)
        source_files = list(dataset_dir.glob("source.*"))
        if not source_files:
            raise HTTPException(status_code=404, detail="Dataset file missing")
        
        source_path = source_files[0]
        content = source_path.read_bytes()
        filename = metadata.get("filename", source_path.name)
        
        # Upload to OpenAI
        api_key = self.settings.openai_api_key
        if not api_key:
            raise HTTPException(status_code=500, detail="OpenAI API key not configured")
        
        openai_file_id = await upload_to_openai(content, filename, api_key)
        
        if not openai_file_id:
            raise HTTPException(status_code=500, detail="Failed to upload to OpenAI")
        
        # Update metadata
        metadata["openai_file_id"] = openai_file_id
        metadata["updated_at"] = self._now()
        self._write_metadata(dataset_id, metadata)
        
        return {
            "status": "uploaded",
            "dataset_id": dataset_id,
            "openai_file_id": openai_file_id,
        }

