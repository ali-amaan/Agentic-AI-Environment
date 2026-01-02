"""Container File Synchronization Service.

This module provides robust synchronization of files from OpenAI Code Interpreter
containers to local session storage. It ensures all files are saved before
containers expire (20 min inactivity timeout).
"""

from __future__ import annotations

import asyncio
import json
import logging
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Set

import httpx

logger = logging.getLogger(__name__)


# MIME type mapping for all OpenAI-supported file types
MIME_TYPE_MAP: Dict[str, str] = {
    # Code files
    ".py": "text/x-python",
    ".js": "text/javascript",
    ".ts": "application/typescript",
    ".java": "text/x-java",
    ".cpp": "text/x-c++",
    ".c": "text/x-c",
    ".cs": "text/x-csharp",
    ".rb": "text/x-ruby",
    ".php": "text/x-php",
    ".sh": "application/x-sh",
    ".css": "text/css",
    ".tex": "text/x-tex",
    # Data files
    ".csv": "text/csv",
    ".json": "application/json",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".xml": "application/xml",
    # Document files
    ".pdf": "application/pdf",
    ".doc": "application/msword",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".md": "text/markdown",
    ".txt": "text/plain",
    ".html": "text/html",
    # Presentations
    ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    # Images
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    # Archives
    ".zip": "application/zip",
    ".tar": "application/x-tar",
    ".pkl": "application/octet-stream",
}


@dataclass
class SyncResult:
    """Result of a container sync operation."""
    
    success: bool
    files_synced: int = 0
    files_skipped: int = 0
    files_failed: int = 0
    errors: List[str] = field(default_factory=list)
    
    def to_dict(self) -> Dict[str, Any]:
        return {
            "success": self.success,
            "files_synced": self.files_synced,
            "files_skipped": self.files_skipped,
            "files_failed": self.files_failed,
            "errors": self.errors,
        }


class ContainerFileSyncService:
    """
    Synchronizes all files from OpenAI Code Interpreter containers to local storage.
    
    Features:
    - Comprehensive file discovery (lists ALL files in container)
    - Deduplication (tracks synced files by container_id + file_id)
    - Error resilience (individual failures don't stop sync)
    - Simple retry logic (2 attempts with 2s delay)
    - Health verification (checks file saved correctly)
    """
    
    # Files to skip during sync (system files, temp files)
    SKIP_PATTERNS = {
        ".pyc",
        "__pycache__",
        ".git",
        ".DS_Store",
    }
    
    # File sources to include (skip user-uploaded files)
    INCLUDE_SOURCES = {"assistant"}
    
    def __init__(self, api_key: str, session_store: Any):
        """
        Initialize the sync service.
        
        Args:
            api_key: OpenAI API key
            session_store: SessionStore instance for saving files
        """
        self._api_key = api_key
        self._session_store = session_store
        self._base_url = "https://api.openai.com/v1"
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
    
    async def sync_container_files(
        self,
        container_id: str,
        session_id: str,
    ) -> SyncResult:
        """
        Sync all files from a container to local session storage.
        
        This method:
        1. Lists all files in the container
        2. Filters out already-synced files
        3. Downloads and saves new files
        4. Handles errors gracefully
        
        Args:
            container_id: The OpenAI container ID
            session_id: The session ID to store files under
            
        Returns:
            SyncResult with sync statistics
        """
        result = SyncResult(success=True)
        
        if not container_id:
            logger.warning("sync_container_files called with empty container_id")
            result.success = False
            result.errors.append("No container_id provided")
            return result
        
        logger.info(f"Starting container sync: container={container_id[:20]}..., session={session_id}")
        
        try:
            # 1. List all files in container
            container_files = await self._list_container_files(container_id)
            
            if not container_files:
                logger.info(f"No files found in container {container_id[:20]}...")
                return result
            
            logger.info(f"Found {len(container_files)} files in container")
            
            # 2. Get already-synced file IDs
            synced_file_ids = self._get_synced_file_ids(session_id)
            
            # 3. Process each file
            for file_info in container_files:
                file_id = file_info.get("id", "")
                file_path = file_info.get("path", "")
                file_bytes = file_info.get("bytes")
                file_source = file_info.get("source", "")
                
                # Skip directories (null bytes or path ends with /)
                # Also handle ANSI escape codes in paths (e.g., from ls -la output)
                clean_path = self._clean_path(file_path)
                if file_bytes is None or clean_path.endswith("/"):
                    logger.debug(f"Skipping directory: {file_path}")
                    result.files_skipped += 1
                    continue
                
                # Skip user-uploaded files (only sync assistant-generated files)
                if file_source not in self.INCLUDE_SOURCES:
                    logger.debug(f"Skipping non-assistant file (source={file_source}): {clean_path}")
                    result.files_skipped += 1
                    continue
                
                # Skip if already synced
                sync_key = f"{container_id}:{file_id}"
                if sync_key in synced_file_ids:
                    logger.debug(f"Skipping already-synced file: {clean_path}")
                    result.files_skipped += 1
                    continue
                
                # Skip system files
                if self._should_skip_file(clean_path):
                    logger.debug(f"Skipping system file: {clean_path}")
                    result.files_skipped += 1
                    continue
                
                # Download and save file
                success, error = await self._sync_single_file(
                    container_id=container_id,
                    session_id=session_id,
                    file_info=file_info,
                )
                
                if success:
                    result.files_synced += 1
                else:
                    result.files_failed += 1
                    if error:
                        result.errors.append(error)
            
            logger.info(
                f"Container sync complete: synced={result.files_synced}, "
                f"skipped={result.files_skipped}, failed={result.files_failed}"
            )
            
        except Exception as e:
            logger.error(f"Container sync failed: {e}")
            result.success = False
            result.errors.append(str(e))
        
        return result
    
    async def _list_container_files_page(
        self,
        container_id: str,
        after: Optional[str] = None,
        limit: int = 100,
    ) -> tuple[List[Dict[str, Any]], bool, Optional[str]]:
        """
        List files in a container with pagination support.
        
        Args:
            container_id: The container ID
            after: Cursor for pagination (file ID to start after)
            limit: Maximum files per page (1-100, default 100)
            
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
                logger.warning(f"Container not found or expired: {container_id[:20]}...")
                return [], False, None
            else:
                logger.warning(f"Failed to list container files: HTTP {response.status_code}")
                return [], False, None
                
        except Exception as e:
            logger.error(f"Error listing container files: {e}")
            return [], False, None
    
    async def _list_container_files(self, container_id: str) -> List[Dict[str, Any]]:
        """
        List ALL files in a container with pagination.
        
        Handles pagination to retrieve all files, not just the first page.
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
        
        logger.debug(f"Listed {len(all_files)} total files in container {container_id[:20]}...")
        return all_files
    
    async def _download_file(
        self,
        container_id: str,
        file_id: str,
        retry: bool = True,
    ) -> Optional[bytes]:
        """
        Download file content from container with retry logic.
        
        Args:
            container_id: The container ID
            file_id: The file ID
            retry: Whether to retry on failure (default True)
            
        Returns:
            File bytes or None if download failed
        """
        url = f"{self._base_url}/containers/{container_id}/files/{file_id}/content"
        headers = {"Authorization": f"Bearer {self._api_key}"}
        
        max_attempts = 2 if retry else 1
        
        for attempt in range(max_attempts):
            try:
                client = await self._get_client()
                response = await client.get(url, headers=headers)
                
                if response.status_code == 200:
                    return response.content
                elif response.status_code == 404:
                    logger.warning(f"File not found: {file_id}")
                    return None
                elif response.status_code == 429:
                    # Rate limited - wait and retry
                    if attempt < max_attempts - 1:
                        logger.warning("Rate limited, waiting 2s before retry...")
                        await asyncio.sleep(2)
                        continue
                else:
                    logger.warning(f"Download failed: HTTP {response.status_code}")
                    if attempt < max_attempts - 1:
                        await asyncio.sleep(2)
                        continue
                    return None
                    
            except Exception as e:
                logger.error(f"Download error (attempt {attempt + 1}): {e}")
                if attempt < max_attempts - 1:
                    await asyncio.sleep(2)
                    continue
                return None
        
        return None
    
    async def _sync_single_file(
        self,
        container_id: str,
        session_id: str,
        file_info: Dict[str, Any],
    ) -> tuple[bool, Optional[str]]:
        """
        Sync a single file from container to local storage.
        
        Args:
            container_id: The container ID
            session_id: The session ID
            file_info: File metadata from container API
            
        Returns:
            Tuple of (success, error_message)
        """
        file_id = file_info.get("id", "")
        file_path = file_info.get("path", "")
        file_bytes = file_info.get("bytes", 0)
        
        # Extract filename from path
        filename = self._extract_filename(file_path)
        
        try:
            # Download file
            content = await self._download_file(container_id, file_id)
            
            if content is None:
                return False, f"Failed to download file: {filename}"
            
            # Detect MIME type
            mime_type = self._detect_mime_type(filename, content)
            
            # Save to session storage
            metadata = self._session_store.save_generated_file(
                session_id=session_id,
                content=content,
                filename=filename,
                mime_type=mime_type,
                original_file_id=file_id,
            )
            
            # Verify file was saved correctly
            if not self._verify_saved_file(metadata, len(content)):
                return False, f"File verification failed: {filename}"
            
            # Update sync state
            self._mark_file_synced(session_id, container_id, file_id)
            
            logger.info(f"Synced file: {filename} ({len(content)} bytes)")
            return True, None
            
        except Exception as e:
            error_msg = f"Error syncing {filename}: {str(e)}"
            logger.error(error_msg)
            return False, error_msg
    
    def _should_skip_file(self, file_path: str) -> bool:
        """Check if a file should be skipped during sync."""
        for pattern in self.SKIP_PATTERNS:
            if pattern in file_path:
                return True
        return False
    
    def _clean_path(self, file_path: str) -> str:
        """
        Clean a file path by removing ANSI escape codes and normalizing.
        
        OpenAI container API sometimes returns paths with ANSI color codes
        embedded (e.g., from ls -la output in the container).
        """
        import re
        # Remove ANSI escape codes
        ansi_escape = re.compile(r'\x1B(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~])')
        clean = ansi_escape.sub('', file_path)
        return clean.strip()
    
    def _extract_filename(self, file_path: str) -> str:
        """Extract filename from container file path."""
        if not file_path:
            return "unknown"
        
        # Container paths are like: /mnt/data/abc123-filename.ext
        parts = file_path.split("/")
        raw_name = parts[-1] if parts else "unknown"
        
        # Some files have hash prefixes like "abc123-filename.ext"
        # Try to extract the actual filename
        if "-" in raw_name and len(raw_name.split("-")[0]) == 32:
            # Looks like hash prefix, remove it
            raw_name = "-".join(raw_name.split("-")[1:])
        
        return raw_name or "unknown"
    
    def _detect_mime_type(self, filename: str, content: bytes) -> str:
        """Detect MIME type from filename and content."""
        # First try extension-based detection
        ext = Path(filename).suffix.lower()
        if ext in MIME_TYPE_MAP:
            return MIME_TYPE_MAP[ext]
        
        # Fall back to magic bytes detection
        if content[:4] == b"\x89PNG":
            return "image/png"
        elif content[:3] == b"\xff\xd8\xff":
            return "image/jpeg"
        elif content[:4] == b"%PDF":
            return "application/pdf"
        elif content[:2] == b"PK":
            # Could be xlsx, docx, pptx, or zip
            if ext in (".xlsx", ".docx", ".pptx"):
                return MIME_TYPE_MAP.get(ext, "application/zip")
            return "application/zip"
        elif content[:5] == b"GIF87" or content[:5] == b"GIF89":
            return "image/gif"
        
        # Default to octet-stream
        return "application/octet-stream"
    
    def _verify_saved_file(self, metadata: Dict[str, Any], expected_size: int) -> bool:
        """Verify that a file was saved correctly."""
        try:
            file_path = Path(metadata.get("path", ""))
            
            if not file_path.exists():
                logger.warning(f"Saved file does not exist: {file_path}")
                return False
            
            actual_size = file_path.stat().st_size
            if actual_size != expected_size:
                logger.warning(
                    f"File size mismatch: expected {expected_size}, got {actual_size}"
                )
                return False
            
            # Try to read the file to ensure it's accessible
            _ = file_path.read_bytes()
            return True
            
        except Exception as e:
            logger.warning(f"File verification error: {e}")
            return False
    
    def _get_synced_file_ids(self, session_id: str) -> Set[str]:
        """Get set of already-synced file IDs for a session."""
        synced = set()
        
        try:
            files = self._session_store.list_generated_files(session_id)
            for f in files:
                original_id = f.get("original_file_id")
                container_id = f.get("container_id", "")
                if original_id:
                    # Create sync key
                    synced.add(f"{container_id}:{original_id}")
                    # Also add just the file_id for backward compatibility
                    synced.add(f":{original_id}")
        except Exception as e:
            logger.warning(f"Error loading synced files: {e}")
        
        return synced
    
    def _mark_file_synced(
        self,
        session_id: str,
        container_id: str,
        file_id: str,
    ) -> None:
        """Mark a file as synced (update metadata with container_id)."""
        # The file is already saved via save_generated_file which includes original_file_id
        # We need to update the last saved file with container_id
        try:
            files = self._session_store.list_generated_files(session_id)
            if files:
                # Find the file we just saved and update it with container_id
                for f in files:
                    if f.get("original_file_id") == file_id and not f.get("container_id"):
                        f["container_id"] = container_id
                
                # Re-save the index
                index_path = self._session_store._session_path(session_id, "files_index.json")
                with index_path.open("w", encoding="utf-8") as fp:
                    json.dump(files, fp, indent=2)
                    
        except Exception as e:
            logger.warning(f"Error marking file as synced: {e}")
    
    def _save_sync_state(
        self,
        session_id: str,
        container_id: str,
        synced_ids: Set[str],
    ) -> None:
        """Save sync state to session metadata."""
        try:
            sync_state = {
                "last_sync_time": datetime.now(timezone.utc).isoformat(),
                "container_id": container_id,
                "synced_file_ids": list(synced_ids),
            }
            
            state_path = self._session_store._session_path(session_id, "sync_state.json")
            with state_path.open("w", encoding="utf-8") as f:
                json.dump(sync_state, f, indent=2)
                
        except Exception as e:
            logger.warning(f"Error saving sync state: {e}")
    
    def _load_sync_state(self, session_id: str) -> Dict[str, Any]:
        """Load sync state from session metadata."""
        try:
            state_path = self._session_store._session_path(session_id, "sync_state.json")
            if state_path.exists():
                with state_path.open("r", encoding="utf-8") as f:
                    return json.load(f)
        except Exception as e:
            logger.warning(f"Error loading sync state: {e}")
        
        return {}

