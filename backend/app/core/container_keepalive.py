"""Session-Level Container Keep-Alive Service.

This module provides a global service to keep containers alive for the entire
session duration. Containers are tracked per session and refreshed periodically
to prevent expiration. Containers are only cleaned up when the session ends.

Also integrates with the container polling service to automatically poll
containers for new files.
"""

from __future__ import annotations

import asyncio
import logging
from typing import TYPE_CHECKING, Dict, Optional, Set
import httpx

if TYPE_CHECKING:
    from .container_polling import ContainerFilePollingService

logger = logging.getLogger(__name__)


class SessionContainerKeepAlive:
    """
    Global service to keep containers alive per session.
    
    Containers expire after 20 minutes of inactivity. This service
    refreshes them every 10 minutes to prevent expiration during
    long-running operations. Containers persist for the entire session
    and are only cleaned up when the session is reset or deleted.
    """
    
    REFRESH_INTERVAL = 600  # 10 minutes (600 seconds) - refresh before 20 min expiry
    
    def __init__(self, api_key: str):
        """
        Initialize the global keep-alive service.
        
        Args:
            api_key: OpenAI API key for container operations
        """
        self._api_key = api_key
        self._session_containers: Dict[str, Set[str]] = {}  # session_id -> set of container_ids
        self._task: Optional[asyncio.Task] = None
        self._running = False
        self._base_url = "https://api.openai.com/v1"
        self._lock = asyncio.Lock()
        
        # Reference to polling service (set later)
        self._polling_service: Optional["ContainerFilePollingService"] = None
    
    def set_polling_service(self, polling_service: "ContainerFilePollingService") -> None:
        """Set the polling service reference for integration."""
        self._polling_service = polling_service
    
    def add_container(self, session_id: str, container_id: str) -> None:
        """Add a container to keep alive for a session."""
        if not session_id or not container_id:
            return
        
        # Use a coroutine to handle async lock
        async def _add():
            async with self._lock:
                if session_id not in self._session_containers:
                    self._session_containers[session_id] = set()
                self._session_containers[session_id].add(container_id)
                logger.info(f"Added container to keep-alive for session {session_id[:20]}...: {container_id[:20]}...")
        
        # Try to run in event loop
        try:
            loop = asyncio.get_event_loop()
            if loop.is_running():
                asyncio.create_task(_add())
            else:
                loop.run_until_complete(_add())
        except RuntimeError:
            # No event loop, store synchronously (will be added on next async call)
            # For now, we'll use a synchronous approach with a queue
            if session_id not in self._session_containers:
                self._session_containers[session_id] = set()
            self._session_containers[session_id].add(container_id)
            logger.info(f"Added container to keep-alive for session {session_id[:20]}...: {container_id[:20]}...")
        
        # Also register with polling service if available
        if self._polling_service:
            self._polling_service.add_container(session_id, container_id)
    
    def remove_session(self, session_id: str) -> None:
        """Remove all containers for a session (when session ends)."""
        async def _remove():
            async with self._lock:
                if session_id in self._session_containers:
                    containers = self._session_containers.pop(session_id)
                    logger.info(f"Removed {len(containers)} container(s) from keep-alive for session {session_id[:20]}...")
        
        try:
            loop = asyncio.get_event_loop()
            if loop.is_running():
                asyncio.create_task(_remove())
            else:
                loop.run_until_complete(_remove())
        except RuntimeError:
            # No event loop, remove synchronously
            if session_id in self._session_containers:
                containers = self._session_containers.pop(session_id)
                logger.info(f"Removed {len(containers)} container(s) from keep-alive for session {session_id[:20]}...")
        
        # Also remove from polling service if available
        if self._polling_service:
            self._polling_service.remove_session(session_id)
    
    async def _refresh_container(self, container_id: str) -> bool:
        """Refresh a single container by retrieving it."""
        url = f"{self._base_url}/containers/{container_id}"
        headers = {
            "Authorization": f"Bearer {self._api_key}",
        }
        
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.get(url, headers=headers)
                if response.status_code == 200:
                    return True
                elif response.status_code == 404:
                    logger.debug(f"Container expired or not found: {container_id[:20]}...")
                    return False
                else:
                    logger.warning(f"Failed to refresh container: HTTP {response.status_code}")
                    return False
        except Exception as e:
            logger.warning(f"Error refreshing container {container_id[:20]}...: {e}")
            return False
    
    async def _keep_alive_loop(self) -> None:
        """Background task that periodically refreshes all containers."""
        logger.info("Session container keep-alive service started")
        
        while self._running:
            try:
                async with self._lock:
                    # Get all containers across all sessions
                    all_containers = []
                    for session_id, containers in self._session_containers.items():
                        for container_id in containers:
                            all_containers.append((session_id, container_id))
                
                # Refresh all containers
                if all_containers:
                    logger.debug(f"Refreshing {len(all_containers)} container(s) across {len(self._session_containers)} session(s)...")
                    tasks = [self._refresh_container(cid) for _, cid in all_containers]
                    results = await asyncio.gather(*tasks, return_exceptions=True)
                    
                    # Remove expired containers
                    async with self._lock:
                        for (session_id, container_id), result in zip(all_containers, results):
                            if result is not True:
                                # Container expired or error - remove it
                                if session_id in self._session_containers:
                                    self._session_containers[session_id].discard(container_id)
                                    if not self._session_containers[session_id]:
                                        self._session_containers.pop(session_id, None)
                
                # Wait for next refresh cycle
                await asyncio.sleep(self.REFRESH_INTERVAL)
                
            except asyncio.CancelledError:
                logger.info("Session container keep-alive service cancelled")
                break
            except Exception as e:
                logger.error(f"Error in keep-alive loop: {e}")
                # Continue running even if there's an error
                await asyncio.sleep(60)  # Wait 1 minute before retrying
    
    async def start(self) -> None:
        """Start the keep-alive background task."""
        if self._running:
            return
        
        self._running = True
        self._task = asyncio.create_task(self._keep_alive_loop())
        logger.info("Session container keep-alive service started")
    
    async def stop(self) -> None:
        """Stop the keep-alive background task."""
        if not self._running:
            return
        
        self._running = False
        if self._task:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
        
        logger.info("Session container keep-alive service stopped")
    
    async def cleanup_session_containers(self, session_id: str) -> None:
        """
        Clean up all containers for a session by deleting them.
        
        This should be called when a session is reset or deleted.
        """
        async with self._lock:
            containers = self._session_containers.get(session_id, set()).copy()
        
        if not containers:
            return
        
        logger.info(f"Cleaning up {len(containers)} container(s) for session {session_id[:20]}...")
        
        # Delete all containers
        from .tools import delete_container
        tasks = [delete_container(self._api_key, cid) for cid in containers]
        results = await asyncio.gather(*tasks, return_exceptions=True)
        
        # Remove from tracking
        self.remove_session(session_id)
        
        successful = sum(1 for r in results if r is True)
        logger.info(f"Cleaned up {successful}/{len(containers)} container(s) for session {session_id[:20]}...")


# Global instance
_global_keepalive: Optional[SessionContainerKeepAlive] = None


def get_global_keepalive(api_key: str) -> SessionContainerKeepAlive:
    """Get or create the global container keep-alive service."""
    global _global_keepalive
    if _global_keepalive is None:
        _global_keepalive = SessionContainerKeepAlive(api_key)
    return _global_keepalive

