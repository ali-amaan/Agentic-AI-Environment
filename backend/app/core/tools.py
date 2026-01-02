"""Tool execution utilities for Stage 2 agent.

This module handles execution of custom function tools. The Code Interpreter
tool is handled by OpenAI directly - we only need to manage local functions
like web search here.
"""

from __future__ import annotations

import base64
import json
import logging
import traceback
from dataclasses import dataclass
from typing import Any, Dict, Optional

import httpx

logger = logging.getLogger(__name__)

try:
    from duckduckgo_search import DDGS  # type: ignore
except ImportError:
    DDGS = None


@dataclass
class ToolResult:
    """Result from executing a tool."""
    ok: bool
    output: Any
    error: Optional[str] = None

    def to_dict(self) -> Dict[str, Any]:
        return {"ok": self.ok, "output": self.output, "error": self.error}

    def to_json(self) -> str:
        return json.dumps(self.to_dict(), default=str)


class FunctionExecutor:
    """
    Executes custom function tools for Stage 2.
    
    Code Interpreter is handled by OpenAI - this class only handles
    local function tools like web search.
    """

    async def execute(self, name: str, arguments: Dict[str, Any]) -> ToolResult:
        """Execute a function tool by name."""
        if name == "search_web":
            return await self._search_web(arguments)
        return ToolResult(ok=False, output=None, error=f"Unknown function: {name}")

    async def _search_web(self, args: Dict[str, Any]) -> ToolResult:
        """Execute web search using DuckDuckGo."""
        query = str(args.get("query", "")).strip()
        num_results = min(max(1, int(args.get("num_results", 3))), 5)

        if not query:
            return ToolResult(ok=False, output=None, error="Empty search query")

        if DDGS is None:
            return ToolResult(
                ok=False,
                output=None,
                error="Web search unavailable: duckduckgo-search not installed"
            )

        try:
            results = []
            with DDGS() as ddgs:
                for r in ddgs.text(query, max_results=num_results):
                    results.append({
                        "title": r.get("title", ""),
                        "url": r.get("href", ""),
                        "snippet": r.get("body", ""),
                    })
            return ToolResult(ok=True, output=results)
        except Exception as e:
            return ToolResult(
                ok=False,
                output=None,
                error=f"Search failed: {str(e)}"
            )


class FileUploader:
    """
    Uploads files to OpenAI's Files API for use as model inputs.
    """

    def __init__(self, api_key: str):
        self._api_key = api_key
        self._base_url = "https://api.openai.com/v1"

    async def upload_dataset(
        self,
        content: str,
        filename: str = "dataset.csv",
    ) -> Optional[str]:
        """
        Upload a dataset to OpenAI Files API.
        
        Args:
            content: The file content as string
            filename: Name for the file
            
        Returns:
            File ID if successful, None otherwise
        """
        url = f"{self._base_url}/files"
        headers = {
            "Authorization": f"Bearer {self._api_key}",
        }
        
        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                files = {
                    "file": (filename, content.encode("utf-8"), "text/csv"),
                    "purpose": (None, "user_data"),
                }
                response = await client.post(url, headers=headers, files=files)
                if response.status_code in (200, 201):
                    data = response.json()
                    return data.get("id")
                return None
        except Exception:
            return None


class ContainerFileManager:
    """
    Manages downloading files from OpenAI containers.
    
    When Code Interpreter generates files (charts, CSVs, PDFs), this class
    downloads them for display in the frontend.
    """

    def __init__(self, api_key: str):
        self._api_key = api_key
        self._base_url = "https://api.openai.com/v1"

    async def download_file(self, container_id: str, file_id: str) -> Optional[bytes]:
        """
        Download file content from a container.
        
        Args:
            container_id: The container ID
            file_id: The file ID within the container
            
        Returns:
            File bytes or None if download failed
        """
        url = f"{self._base_url}/containers/{container_id}/files/{file_id}/content"
        headers = {
            "Authorization": f"Bearer {self._api_key}",
        }
        
        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.get(url, headers=headers)
                if response.status_code == 200:
                    return response.content
                return None
        except Exception:
            return None

    async def list_container_files(self, container_id: str) -> list:
        """
        List all files in a container.
        
        Args:
            container_id: The container ID
            
        Returns:
            List of file objects with id, path, etc.
        """
        url = f"{self._base_url}/containers/{container_id}/files"
        headers = {
            "Authorization": f"Bearer {self._api_key}",
        }
        
        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.get(url, headers=headers)
                if response.status_code == 200:
                    data = response.json()
                    return data.get("data", [])
                return []
        except Exception:
            return []

    async def find_file_by_path(self, container_id: str, file_path: str) -> Optional[dict]:
        """
        Find a file in the container by its path.
        
        Args:
            container_id: The container ID
            file_path: The file path (e.g., /mnt/data/file.pdf)
            
        Returns:
            File object with id, path, etc. or None if not found
        """
        files = await self.list_container_files(container_id)
        
        for f in files:
            # Check if the path matches
            f_path = f.get("path", "")
            # Handle various path formats
            if f_path == file_path:
                return f
            # Also check if the filename matches (path might have hash prefix)
            if file_path.split("/")[-1] in f_path:
                return f
            # Check if file_path ends with the expected filename
            expected_name = file_path.split("/")[-1]
            if f_path.endswith(expected_name):
                return f
        
        return None

    async def download_file_by_path(self, container_id: str, file_path: str) -> Optional[tuple]:
        """
        Download a file from a container by its path.
        
        Args:
            container_id: The container ID
            file_path: The file path (e.g., /mnt/data/file.pdf)
            
        Returns:
            Tuple of (bytes, file_info) or None if not found
        """
        file_info = await self.find_file_by_path(container_id, file_path)
        if not file_info:
            return None
        
        file_id = file_info.get("id")
        if not file_id:
            return None
        
        content = await self.download_file(container_id, file_id)
        if content:
            return (content, file_info)
        return None

    async def download_file_as_base64(
        self,
        container_id: str,
        file_id: str,
    ) -> Optional[Dict[str, str]]:
        """
        Download a file and return as base64 with metadata.
        
        Returns:
            Dict with 'data' (base64), 'filename', 'mime_type' or None
        """
        content = await self.download_file(container_id, file_id)
        if content is None:
            return None

        # Detect mime type from content or file extension
        b64 = base64.b64encode(content).decode("utf-8")
        
        # Simple mime detection based on magic bytes
        mime_type = "application/octet-stream"
        if content[:4] == b"\x89PNG":
            mime_type = "image/png"
        elif content[:3] == b"\xff\xd8\xff":
            mime_type = "image/jpeg"
        elif content[:4] == b"%PDF":
            mime_type = "application/pdf"
        elif content[:2] == b"PK":
            mime_type = "application/zip"
        
        return {
            "data": b64,
            "mime_type": mime_type,
            "file_id": file_id,
            "container_id": container_id,
        }

    async def upload_csv_to_container(
        self,
        container_id: str,
        csv_content: str,
        filename: str = "dataset.csv",
    ) -> Optional[str]:
        """
        Upload CSV data to a container.
        
        Args:
            container_id: The container ID
            csv_content: CSV content as string
            filename: Name for the file in the container
            
        Returns:
            File ID if successful, None otherwise
        """
        url = f"{self._base_url}/containers/{container_id}/files"
        headers = {
            "Authorization": f"Bearer {self._api_key}",
        }
        
        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                # Use multipart upload
                files = {
                    "file": (filename, csv_content.encode("utf-8"), "text/csv")
                }
                response = await client.post(url, headers=headers, files=files)
                if response.status_code in (200, 201):
                    data = response.json()
                    return data.get("id")
                return None
        except Exception:
            return None


async def create_container(
    api_key: str, 
    name: str = "stage2-analysis",
    memory_limit: str = "4g",
) -> Optional[str]:
    """
    Create a new container for Code Interpreter.
    
    Args:
        api_key: OpenAI API key
        name: Container name
        memory_limit: Memory limit for the container (1g, 4g, 16g, 64g)
        
    Returns:
        Container ID if successful, None otherwise
    """
    url = "https://api.openai.com/v1/containers"
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    payload = {
        "name": name,
        "memory_limit": memory_limit,
    }
    
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(url, headers=headers, json=payload)
            if response.status_code in (200, 201):
                data = response.json()
                return data.get("id")
            return None
    except Exception:
        return None


async def refresh_container(api_key: str, container_id: str) -> bool:
    """
    Refresh a container's last_active_at timestamp to prevent expiration.
    
    According to OpenAI docs, retrieving a container refreshes its last_active_at.
    This should be called periodically (every 10-15 minutes) during long operations.
    
    Args:
        api_key: OpenAI API key
        container_id: The container ID to refresh
        
    Returns:
        True if refresh successful, False otherwise
    """
    url = f"https://api.openai.com/v1/containers/{container_id}"
    headers = {
        "Authorization": f"Bearer {api_key}",
    }
    
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(url, headers=headers)
            if response.status_code == 200:
                return True
            elif response.status_code == 404:
                logger.warning(f"Container not found or already expired: {container_id[:20]}...")
                return False
            else:
                logger.warning(f"Failed to refresh container: HTTP {response.status_code}")
                return False
    except Exception as e:
        logger.warning(f"Error refreshing container: {e}")
        return False


async def delete_container(api_key: str, container_id: str) -> bool:
    """
    Delete a container.
    
    Args:
        api_key: OpenAI API key
        container_id: The container ID to delete
        
    Returns:
        True if deletion successful, False otherwise
    """
    url = f"https://api.openai.com/v1/containers/{container_id}"
    headers = {
        "Authorization": f"Bearer {api_key}",
    }
    
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.delete(url, headers=headers)
            if response.status_code in (200, 204):
                return True
            elif response.status_code == 404:
                logger.debug(f"Container already deleted: {container_id[:20]}...")
                return True  # Already deleted is fine
            else:
                logger.warning(f"Failed to delete container: HTTP {response.status_code}")
                return False
    except Exception as e:
        logger.warning(f"Error deleting container: {e}")
        return False
