"""Data service for dataset operations."""

from __future__ import annotations

from textwrap import dedent
from typing import Any, Dict

from ..tools import data_tools


class DataService:
    """
    Service for dataset-related operations.
    
    Provides methods for analyzing dataset content, computing statistics,
    and generating context strings for LLM prompts.
    """

    def __init__(self, dataset_text: str) -> None:
        """
        Initialize the data service.
        
        Args:
            dataset_text: Raw dataset content as text/CSV
        """
        self._dataset_text = dataset_text
        self._overview_cache: Dict[str, Any] | None = None

    @property
    def dataset_text(self) -> str:
        """Get the raw dataset text."""
        return self._dataset_text

    def overview(self) -> Dict[str, Any]:
        """
        Get dataset overview including rows, columns, dtypes, and preview.
        
        Returns:
            Dictionary with dataset metadata and preview
        """
        if self._overview_cache is not None:
            return self._overview_cache
        try:
            self._overview_cache = data_tools.dataset_overview(self._dataset_text)
        except Exception:
            self._overview_cache = {"rows": 0, "columns": [], "dtypes": {}, "preview": []}
        return self._overview_cache

    def basic_statistics(self) -> Dict[str, Any]:
        """
        Compute basic statistics for numeric columns.
        
        Returns:
            Dictionary with numeric column statistics
        """
        try:
            return data_tools.basic_statistics(self._dataset_text)
        except Exception:
            return {"numeric_summary": {}}

    def column_value_counts(self, max_cols: int = 3) -> Dict[str, Any]:
        """
        Get value counts for categorical columns.
        
        Args:
            max_cols: Maximum number of columns to analyze
            
        Returns:
            Dictionary with value counts per column
        """
        try:
            return data_tools.column_value_counts(self._dataset_text, max_cols=max_cols)
        except Exception:
            return {"value_counts": {}}

    def snippet(self, *, max_lines: int = 50, max_chars: int = 20000) -> str:
        """
        Return a bounded raw-text snippet of the dataset.
        
        Args:
            max_lines: Maximum number of lines to include
            max_chars: Maximum number of characters
            
        Returns:
            Truncated dataset text
        """
        if not self._dataset_text:
            return ""
        lines = self._dataset_text.splitlines()
        head = "\n".join(lines[: max(1, int(max_lines))])
        if len(head) > max_chars:
            return head[: max_chars - 3] + "..."
        return head

    def context(self) -> str:
        """
        Generate a compact, model-friendly dataset context string.
        
        Returns:
            Formatted string with dataset summary for LLM prompts
        """
        ov = self.overview()
        preview = ov.get("preview", [])
        dtypes = ov.get("dtypes", {})
        snippet = self.snippet()
        return dedent(
            f"""
            Dataset summary:
            - rows: {ov.get('rows')}
            - columns: {ov.get('columns')}
            - dtypes: {dtypes}
            - preview_rows (up to 5): {preview}

            Raw dataset snippet (first ~50 lines):
            {snippet}
            """
        ).strip()

    def build_thinking_summary(self, task: str) -> str:
        """
        Generate a deterministic, user-facing thinking summary.
        
        This provides immediate progress feedback without requiring an API call.
        
        Args:
            task: The analysis task
            
        Returns:
            Formatted thinking summary bullets
        """
        ov = self.overview()
        cols = ov.get("columns", []) or []
        text_cols = [
            c for c in cols
            if any(k in c.lower() for k in ("review", "text", "comment", "feedback", "title"))
        ]
        rating_cols = [
            c for c in cols
            if any(k in c.lower() for k in ("rating", "score", "recommended"))
        ]
        bullets = [
            f"- Goal: {task}",
            f"- I'll ground everything in the uploaded dataset (rows={ov.get('rows')}, columns={len(cols)}).",
        ]
        if rating_cols:
            bullets.append(f"- I'll quantify key metrics using: {rating_cols[:5]}")
        if text_cols:
            bullets.append(f"- I'll extract themes/sentiment signals from: {text_cols[:5]}")
        bullets.append(
            "- Output: concise findings + a few concrete examples pulled from the dataset preview/snippet."
        )
        return "Thinking summary (high-level):\n" + "\n".join(bullets)

    @property
    def columns(self) -> list:
        """Get the list of column names."""
        return self.overview().get("columns", [])

    @property
    def row_count(self) -> int:
        """Get the number of rows."""
        return self.overview().get("rows", 0)

