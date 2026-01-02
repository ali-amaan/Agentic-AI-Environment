"""Container File Polling Service.

This module provides a background service that polls containers for new files
and downloads them to local storage. The service:
- Starts polling when a container is registered
- Polls every 60 seconds for new files
- Downloads all discovered files recursively
- Tracks downloaded files to avoid duplicates
- Continues until session is cleared/reset
"""

from __future__ import annotations

import asyncio
import logging
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, TYPE_CHECKING

import httpx

if TYPE_CHECKING:
    from ..sessions.store import SessionStore

logger = logging.getLogger(__name__)


# MIME type mapping for file detection
MIME_TYPE_MAP: Dict[str, str] = {
    ".py": "text/x-python",
    ".js": "text/javascript",
    ".ts": "application/typescript",
    ".csv": "text/csv",
    ".json": "application/json",
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".txt": "text/plain",
    ".md": "text/markdown",
    ".html": "text/html",
    ".xml": "application/xml",
    ".zip": "application/zip",
}


@dataclass
class PollResult:
    """Result of a polling operation."""
    success: bool
    files_downloaded: int = 0
    files_skipped: int = 0
    errors: List[str] = field(default_factory=list)


class ContainerFilePollingService:
    """
    Polls containers for new files and downloads them to local storage.
    
    This service:
    - Runs in the background
    - Polls all registered containers every 60 seconds
    - Downloads new files (assistant-generated only)
    - Tracks downloaded files to avoid duplicates
    - Logs activity which refreshes container last_active_at
    """
    
    POLL_INTERVAL = 60  # 1 minute
    
    # Files to skip during polling
    SKIP_PATTERNS = {
        ".pyc",
        "__pycache__",
        ".git",
        ".DS_Store",
    }
    
    # Only download assistant-generated files
    INCLUDE_SOURCES = {"assistant"}
    
    def __init__(self, api_key: str, session_store: "SessionStore"):
        """
        Initialize the polling service.
        
        Args:
            api_key: OpenAI API key
            session_store: SessionStore for saving downloaded files
        """
        self._api_key = api_key
        self._session_store = session_store
        self._base_url = "https://api.openai.com/v1"
        
        # Track containers per session: session_id -> set of container_ids
        self._session_containers: Dict[str, Set[str]] = {}
        
        # Track downloaded files per container: container_id -> set of file_ids
        self._downloaded_files: Dict[str, Set[str]] = {}
        
        # Background task and state
        self._task: Optional[asyncio.Task] = None
        self._running = False
        self._lock = asyncio.Lock()
        
        # HTTP client (reused)
        self._http_client: Optional[httpx.AsyncClient] = None
    
    async def _get_client(self) -> httpx.AsyncClient:
        """Get or create HTTP client."""
        if self._http_client is None or self._http_client.is_closed:
            self._http_client = httpx.AsyncClient(timeout=60.0)
        return self._http_client
    
    async def close(self) -> None:
        """Close the HTTP client."""
        if self._http_client and not self._http_client.is_closed:
            await self._http_client.aclose()
            self._http_client = None
    
    def add_container(self, session_id: str, container_id: str) -> None:
        """
        Register a container for polling.
        
        Args:
            session_id: The session ID
            container_id: The container ID to poll
        """
        if not session_id or not container_id:
            return
        
        # Add synchronously (will be picked up by next poll cycle)
        if session_id not in self._session_containers:
            self._session_containers[session_id] = set()
        
        if container_id not in self._session_containers[session_id]:
            self._session_containers[session_id].add(container_id)
            logger.info(f"📂 Registered container for polling: {container_id[:20]}... (session {session_id[:8]}...)")
            
            # Initialize downloaded files set if not exists
            if container_id not in self._downloaded_files:
                self._downloaded_files[container_id] = set()
    
    def remove_session(self, session_id: str) -> None:
        """
        Remove all containers for a session from polling.
        
        Args:
            session_id: The session ID to remove
        """
        if session_id in self._session_containers:
            containers = self._session_containers.pop(session_id)
            # Clean up downloaded file tracking for these containers
            for container_id in containers:
                self._downloaded_files.pop(container_id, None)
            logger.info(f"Removed {len(containers)} container(s) from polling for session {session_id[:8]}...")
    
    async def _list_all_container_files(self, container_id: str) -> List[Dict[str, Any]]:
        """
        List ALL files in a container with pagination.
        
        Args:
            container_id: The container ID
            
        Returns:
            List of all files in the container
        """
        all_files = []
        after = None
        
        while True:
            files, has_more, last_id = await self._list_container_files_page(
                container_id, after=after, limit=100
            )
            all_files.extend(files)
            
            if not has_more or not last_id:
                break
            after = last_id
        
        return all_files
    
    async def _list_container_files_page(
        self,
        container_id: str,
        after: Optional[str] = None,
        limit: int = 100,
    ) -> tuple[List[Dict[str, Any]], bool, Optional[str]]:
        """
        List files in a container with pagination.
        
        Args:
            container_id: The container ID
            after: Cursor for pagination
            limit: Max files per page
            
        Returns:
            Tuple of (files, has_more, last_id)
        """
        url = f"{self._base_url}/containers/{container_id}/files"
        headers = {"Authorization": f"Bearer {self._api_key}"}
        params = {"limit": min(limit, 100), "order": "asc"}
        if after:
            params["after"] = after
        
        try:
            client = await self._get_client()
            response = await client.get(url, headers=headers, params=params)
            
            if response.status_code == 200:
                data = response.json()
                files = data.get("data", [])
                has_more = data.get("has_more", False)
                last_id = data.get("last_id")
                return files, has_more, last_id
            elif response.status_code == 404:
                logger.debug(f"Container not found or expired: {container_id[:20]}...")
                return [], False, None
            else:
                logger.warning(f"Failed to list container files: HTTP {response.status_code}")
                return [], False, None
                
        except Exception as e:
            logger.error(f"Error listing container files: {e}")
            return [], False, None
    
    async def _download_file(self, container_id: str, file_id: str) -> Optional[bytes]:
        """
        Download a file from the container.
        
        Args:
            container_id: The container ID
            file_id: The file ID
            
        Returns:
            File content as bytes, or None if failed
        """
        url = f"{self._base_url}/containers/{container_id}/files/{file_id}/content"
        headers = {"Authorization": f"Bearer {self._api_key}"}
        
        try:
            client = await self._get_client()
            response = await client.get(url, headers=headers)
            
            if response.status_code == 200:
                return response.content
            elif response.status_code == 404:
                logger.debug(f"File not found: {file_id}")
                return None
            else:
                logger.warning(f"Failed to download file: HTTP {response.status_code}")
                return None
                
        except Exception as e:
            logger.error(f"Error downloading file {file_id}: {e}")
            return None
    
    def _should_skip_file(self, file_path: str) -> bool:
        """Check if file should be skipped."""
        for pattern in self.SKIP_PATTERNS:
            if pattern in file_path:
                return True
        return False
    
    def _extract_filename(self, file_path: str) -> str:
        """Extract filename from container file path."""
        if not file_path:
            return "unknown"
        
        parts = file_path.split("/")
        raw_name = parts[-1] if parts else "unknown"
        
        # Some files have hash prefixes like "abc123-filename.ext"
        if "-" in raw_name and len(raw_name.split("-")[0]) == 32:
            raw_name = "-".join(raw_name.split("-")[1:])
        
        return raw_name or "unknown"
    
    def _detect_mime_type(self, filename: str, content: bytes) -> str:
        """Detect MIME type from filename and content."""
        ext = Path(filename).suffix.lower()
        if ext in MIME_TYPE_MAP:
            return MIME_TYPE_MAP[ext]
        
        # Magic bytes detection
        if content[:4] == b"\x89PNG":
            return "image/png"
        elif content[:3] == b"\xff\xd8\xff":
            return "image/jpeg"
        elif content[:4] == b"%PDF":
            return "application/pdf"
        elif content[:2] == b"PK":
            return "application/zip"
        
        return "application/octet-stream"
    
    def _infer_filename_from_content(self, original_name: str, content: bytes) -> str:
        """
        Try to infer a more descriptive filename from content.
        
        When we only have a cfile_xxx name, we can at least give it
        a proper extension based on the content type.
        
        Args:
            original_name: The original filename (e.g., "cfile_xxx.png")
            content: The file content bytes
            
        Returns:
            A potentially better filename
        """
        # First detect what type of file it is
        if content[:4] == b"\x89PNG":
            ext = ".png"
            prefix = "chart"
        elif content[:3] == b"\xff\xd8\xff":
            ext = ".jpg"
            prefix = "image"
        elif content[:4] == b"%PDF":
            ext = ".pdf"
            prefix = "document"
        elif content[:2] == b"PK":
            # Could be xlsx, docx, pptx, or zip
            # Check for specific signatures
            if b"xl/" in content[:1000]:
                ext = ".xlsx"
                prefix = "spreadsheet"
            elif b"ppt/" in content[:1000]:
                ext = ".pptx"
                prefix = "presentation"
            elif b"word/" in content[:1000]:
                ext = ".docx"
                prefix = "document"
            else:
                ext = ".zip"
                prefix = "archive"
        elif content[:5] == b"GIF87" or content[:5] == b"GIF89":
            ext = ".gif"
            prefix = "image"
        else:
            # Try to detect CSV
            try:
                first_line = content[:500].decode('utf-8', errors='ignore')
                if ',' in first_line and '\n' in first_line:
                    ext = ".csv"
                    prefix = "data"
                else:
                    # Keep original
                    return original_name
            except Exception:
                return original_name
        
        # If original already has this extension, keep it
        if original_name.endswith(ext):
            # Just use a cleaner prefix
            # Extract any timestamp or unique part from the cfile name
            cfile_id = original_name.replace("cfile_", "").split(".")[0]
            short_id = cfile_id[-8:] if len(cfile_id) > 8 else cfile_id
            return f"{prefix}_{short_id}{ext}"
        
        # Generate new name with proper extension
        cfile_id = original_name.replace("cfile_", "").split(".")[0]
        short_id = cfile_id[-8:] if len(cfile_id) > 8 else cfile_id
        return f"{prefix}_{short_id}{ext}"
    
    async def _poll_container(self, session_id: str, container_id: str) -> PollResult:
        """
        Poll a single container for new files.
        
        Args:
            session_id: The session ID
            container_id: The container ID
            
        Returns:
            PollResult with statistics
        """
        result = PollResult(success=True)
        
        try:
            # List all files (this also refreshes container last_active_at)
            all_files = await self._list_all_container_files(container_id)
            
            if not all_files:
                return result
            
            # Get already downloaded files for this container
            downloaded = self._downloaded_files.get(container_id, set())
            
            # Process each file
            for file_info in all_files:
                file_id = file_info.get("id", "")
                file_path = file_info.get("path", "")
                file_bytes = file_info.get("bytes")
                file_source = file_info.get("source", "")
                
                # Skip if already downloaded
                if file_id in downloaded:
                    result.files_skipped += 1
                    continue
                
                # Skip directories (null bytes or path ends with /)
                if file_bytes is None or file_path.endswith("/"):
                    result.files_skipped += 1
                    continue
                
                # Skip non-assistant files
                if file_source not in self.INCLUDE_SOURCES:
                    result.files_skipped += 1
                    continue
                
                # Skip system files
                if self._should_skip_file(file_path):
                    result.files_skipped += 1
                    continue
                
                # Download and save file
                content = await self._download_file(container_id, file_id)
                if content is None:
                    result.errors.append(f"Failed to download: {file_path}")
                    continue
                
                # Try to get descriptive filename from mapping first
                # (captured during streaming when ContainerFile has proper filename)
                filename = self._session_store.get_filename_for_file_id(session_id, file_id)
                
                if not filename:
                    # Fall back to extracting from path
                    filename = self._extract_filename(file_path)
                    
                    # If still looks like a cfile ID, try to infer a better name
                    if filename.startswith("cfile_"):
                        filename = self._infer_filename_from_content(filename, content)
                
                mime_type = self._detect_mime_type(filename, content)
                
                # Save to session storage
                try:
                    self._session_store.save_generated_file(
                        session_id=session_id,
                        content=content,
                        filename=filename,
                        mime_type=mime_type,
                        original_file_id=file_id,
                    )
                    
                    # Mark as downloaded
                    downloaded.add(file_id)
                    self._downloaded_files[container_id] = downloaded
                    
                    result.files_downloaded += 1
                    logger.info(f"📥 Downloaded: {filename} ({len(content)} bytes) from container {container_id[:12]}...")
                    
                except Exception as e:
                    result.errors.append(f"Failed to save {filename}: {str(e)}")
            
        except Exception as e:
            result.success = False
            result.errors.append(str(e))
            logger.error(f"Error polling container {container_id[:20]}...: {e}")
        
        return result
    
    async def _poll_loop(self) -> None:
        """Background task that periodically polls all containers."""
        logger.info("Container file polling service started")
        
        while self._running:
            try:
                # Copy session containers to avoid modification during iteration
                async with self._lock:
                    sessions_to_poll = {
                        sid: set(containers)
                        for sid, containers in self._session_containers.items()
                    }
                
                # Poll all containers
                total_downloaded = 0
                total_containers = 0
                
                for session_id, containers in sessions_to_poll.items():
                    for container_id in containers:
                        total_containers += 1
                        result = await self._poll_container(session_id, container_id)
                        total_downloaded += result.files_downloaded
                        
                        if result.errors:
                            for error in result.errors[:2]:
                                logger.warning(f"Poll error: {error}")
                
                if total_downloaded > 0:
                    logger.info(f"📂 Polling complete: {total_downloaded} new file(s) from {total_containers} container(s)")
                elif total_containers > 0:
                    logger.debug(f"Polling complete: no new files from {total_containers} container(s)")
                
                # Wait for next poll cycle
                await asyncio.sleep(self.POLL_INTERVAL)
                
            except asyncio.CancelledError:
                logger.info("Container file polling service cancelled")
                break
            except Exception as e:
                logger.error(f"Error in polling loop: {e}")
                await asyncio.sleep(30)  # Wait 30 seconds before retrying
    
    async def start(self) -> None:
        """Start the polling background task."""
        if self._running:
            return
        
        self._running = True
        self._task = asyncio.create_task(self._poll_loop())
        logger.info("Container file polling service started")
    
    async def stop(self) -> None:
        """Stop the polling background task."""
        if not self._running:
            return
        
        self._running = False
        if self._task:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
        
        await self.close()
        logger.info("Container file polling service stopped")
    
    async def poll_now(self, session_id: str, container_id: str) -> PollResult:
        """
        Immediately poll a specific container (for manual triggering).
        
        Args:
            session_id: The session ID
            container_id: The container ID
            
        Returns:
            PollResult with statistics
        """
        return await self._poll_container(session_id, container_id)


# Global instance
_global_polling: Optional[ContainerFilePollingService] = None


def get_global_polling(api_key: str, session_store: "SessionStore") -> ContainerFilePollingService:
    """Get or create the global container polling service."""
    global _global_polling
    if _global_polling is None:
        _global_polling = ContainerFilePollingService(api_key, session_store)
    return _global_polling

