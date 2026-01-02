import os
import shutil
import uuid
from pathlib import Path
from typing import Optional, Dict, Any, List
from ..config import get_settings


class SessionStore:
    """Persist session artifacts as text files for transparency."""

    def __init__(self) -> None:
        self.settings = get_settings()
        Path(self.settings.session_dir).mkdir(parents=True, exist_ok=True)

    def _session_path(self, session_id: str, filename: str) -> Path:
        return Path(self.settings.session_dir) / session_id / filename

    def _session_dir(self, session_id: str) -> Path:
        return Path(self.settings.session_dir) / session_id

    def _files_dir(self, session_id: str) -> Path:
        """Get the files directory for a session."""
        return self._session_dir(session_id) / "generated_files"

    def ensure_session(self, session_id: str) -> None:
        Path(self.settings.session_dir, session_id).mkdir(parents=True, exist_ok=True)

    def delete_session(self, session_id: str) -> bool:
        """
        Delete a session and all its data.
        
        Args:
            session_id: The session ID to delete
            
        Returns:
            True if deleted, False if session didn't exist
        """
        session_dir = self._session_dir(session_id)
        if session_dir.exists():
            shutil.rmtree(session_dir)
            return True
        return False

    def session_exists(self, session_id: str) -> bool:
        """Check if a session exists."""
        return self._session_dir(session_id).exists()

    def save_dataset(self, session_id: str, content: str, openai_file_id: str | None = None) -> None:
        self.ensure_session(session_id)
        self._session_path(session_id, "dataset.txt").write_text(content, encoding="utf-8")
        if openai_file_id:
            self._session_path(session_id, "openai_file_id.txt").write_text(openai_file_id, encoding="utf-8")

    def load_dataset(self, session_id: str) -> Optional[str]:
        path = self._session_path(session_id, "dataset.txt")
        if not path.exists():
            return None
        return path.read_text(encoding="utf-8")

    def load_openai_file_id(self, session_id: str) -> Optional[str]:
        path = self._session_path(session_id, "openai_file_id.txt")
        if not path.exists():
            return None
        return path.read_text(encoding="utf-8").strip()

    def append_memory(self, session_id: str, content: str) -> None:
        self.ensure_session(session_id)
        mem_path = self._session_path(session_id, "memory.txt")
        with mem_path.open("a", encoding="utf-8") as f:
            f.write(content + "\n")

    def get_memory(self, session_id: str) -> str:
        mem_path = self._session_path(session_id, "memory.txt")
        if not mem_path.exists():
            return ""
        return mem_path.read_text(encoding="utf-8")

    # -------------------------------------------------------------------------
    # Generated Files Storage (temporary storage for Code Interpreter output)
    # -------------------------------------------------------------------------

    def save_generated_file(
        self,
        session_id: str,
        content: bytes,
        filename: str,
        mime_type: str,
        original_file_id: str | None = None,
    ) -> Dict[str, Any]:
        """
        Save a generated file (from Code Interpreter) to the session.
        
        Args:
            session_id: The session ID
            content: File content as bytes
            filename: Original filename
            mime_type: MIME type of the file
            original_file_id: The original file ID from OpenAI container
            
        Returns:
            Dict with file metadata including local_id for retrieval
        """
        self.ensure_session(session_id)
        files_dir = self._files_dir(session_id)
        files_dir.mkdir(parents=True, exist_ok=True)
        
        # Generate a unique local ID
        local_id = str(uuid.uuid4())
        
        # Sanitize filename
        safe_filename = filename.replace("/", "_").replace("\\", "_")
        file_path = files_dir / f"{local_id}_{safe_filename}"
        
        # Write the file
        file_path.write_bytes(content)
        
        # Save metadata
        metadata = {
            "local_id": local_id,
            "filename": filename,
            "safe_filename": safe_filename,
            "mime_type": mime_type,
            "size_bytes": len(content),
            "original_file_id": original_file_id,
            "path": str(file_path),
        }
        
        # Append to files index
        self._append_file_index(session_id, metadata)
        
        return metadata

    def _append_file_index(self, session_id: str, metadata: Dict[str, Any]) -> None:
        """Append file metadata to the session's file index."""
        import json
        index_path = self._session_path(session_id, "files_index.json")
        
        # Load existing index
        if index_path.exists():
            with index_path.open("r", encoding="utf-8") as f:
                index = json.load(f)
        else:
            index = []
        
        index.append(metadata)
        
        with index_path.open("w", encoding="utf-8") as f:
            json.dump(index, f, indent=2)

    def get_generated_file(self, session_id: str, local_id: str) -> Optional[Dict[str, Any]]:
        """
        Get a generated file's metadata by local ID.
        
        Returns:
            Dict with file metadata or None if not found
        """
        import json
        index_path = self._session_path(session_id, "files_index.json")
        
        if not index_path.exists():
            return None
        
        with index_path.open("r", encoding="utf-8") as f:
            index = json.load(f)
        
        for entry in index:
            if entry.get("local_id") == local_id:
                return entry
        
        return None

    def get_generated_file_content(self, session_id: str, local_id: str) -> Optional[bytes]:
        """
        Get the content of a generated file.
        
        Returns:
            File content as bytes or None if not found
        """
        metadata = self.get_generated_file(session_id, local_id)
        if not metadata:
            return None
        
        file_path = Path(metadata["path"])
        if not file_path.exists():
            return None
        
        return file_path.read_bytes()

    def list_generated_files(self, session_id: str) -> List[Dict[str, Any]]:
        """List all generated files for a session."""
        import json
        index_path = self._session_path(session_id, "files_index.json")
        
        if not index_path.exists():
            return []
        
        with index_path.open("r", encoding="utf-8") as f:
            return json.load(f)

    # -------------------------------------------------------------------------
    # Team Selection Storage (for Stage 4 multi-agent)
    # -------------------------------------------------------------------------

    def save_team_selection(
        self, 
        session_id: str, 
        selected_agent_ids: List[str],
    ) -> Dict[str, Any]:
        """
        Save the team selection for a session.
        
        Args:
            session_id: The session ID
            selected_agent_ids: List of selected agent IDs
            
        Returns:
            Dict with the saved selection
        """
        import json
        from datetime import datetime
        
        self.ensure_session(session_id)
        
        selection = {
            "selected_agent_ids": selected_agent_ids,
            "updated_at": datetime.utcnow().isoformat(),
        }
        
        path = self._session_path(session_id, "team_selection.json")
        with path.open("w", encoding="utf-8") as f:
            json.dump(selection, f, indent=2)
        
        return selection

    def load_team_selection(self, session_id: str) -> Optional[Dict[str, Any]]:
        """
        Load the team selection for a session.
        
        Returns:
            Dict with selected_agent_ids and updated_at, or None if not set
        """
        import json
        
        path = self._session_path(session_id, "team_selection.json")
        if not path.exists():
            return None
        
        try:
            with path.open("r", encoding="utf-8") as f:
                return json.load(f)
        except (json.JSONDecodeError, IOError):
            return None

    # -------------------------------------------------------------------------
    # Container ID Storage (for session-level container management)
    # -------------------------------------------------------------------------

    def save_container_id(self, session_id: str, container_id: str) -> None:
        """
        Save a container ID to session metadata.
        
        Args:
            session_id: The session ID
            container_id: The container ID to save
        """
        import json
        self.ensure_session(session_id)
        
        # Load existing container IDs
        container_ids = self.load_container_ids(session_id)
        if container_id not in container_ids:
            container_ids.append(container_id)
            
            # Save back
            path = self._session_path(session_id, "container_ids.json")
            with path.open("w", encoding="utf-8") as f:
                json.dump({"container_ids": container_ids}, f, indent=2)
    
    def load_container_ids(self, session_id: str) -> List[str]:
        """
        Load all container IDs for a session.
        
        Returns:
            List of container IDs
        """
        import json
        path = self._session_path(session_id, "container_ids.json")
        
        if not path.exists():
            return []
        
        try:
            with path.open("r", encoding="utf-8") as f:
                data = json.load(f)
                return data.get("container_ids", [])
        except (json.JSONDecodeError, IOError):
            return []

    # -------------------------------------------------------------------------
    # File Name Mapping Storage (for descriptive filenames from streaming)
    # -------------------------------------------------------------------------

    def save_file_name_mapping(
        self, 
        session_id: str, 
        file_id: str, 
        filename: str,
        container_id: str | None = None,
    ) -> None:
        """
        Save a file ID to filename mapping.
        
        This is used to preserve descriptive filenames discovered during
        streaming, so the polling service can use them instead of generic
        container file paths.
        
        Args:
            session_id: The session ID
            file_id: The OpenAI file ID (e.g., "cfile_xxx")
            filename: The descriptive filename (e.g., "chart.png")
            container_id: Optional container ID for context
        """
        import json
        self.ensure_session(session_id)
        
        # Load existing mappings
        mappings = self.load_file_name_mappings(session_id)
        
        # Add/update mapping
        mappings[file_id] = {
            "filename": filename,
            "container_id": container_id,
        }
        
        # Save back
        path = self._session_path(session_id, "file_name_mappings.json")
        with path.open("w", encoding="utf-8") as f:
            json.dump(mappings, f, indent=2)

    def load_file_name_mappings(self, session_id: str) -> Dict[str, Dict[str, Any]]:
        """
        Load all file name mappings for a session.
        
        Returns:
            Dict mapping file_id -> {"filename": str, "container_id": str|None}
        """
        import json
        path = self._session_path(session_id, "file_name_mappings.json")
        
        if not path.exists():
            return {}
        
        try:
            with path.open("r", encoding="utf-8") as f:
                return json.load(f)
        except (json.JSONDecodeError, IOError):
            return {}

    def get_filename_for_file_id(self, session_id: str, file_id: str) -> str | None:
        """
        Get the descriptive filename for a file ID.
        
        Args:
            session_id: The session ID
            file_id: The OpenAI file ID
            
        Returns:
            The descriptive filename or None if not found
        """
        mappings = self.load_file_name_mappings(session_id)
        mapping = mappings.get(file_id)
        if mapping:
            return mapping.get("filename")
        return None

