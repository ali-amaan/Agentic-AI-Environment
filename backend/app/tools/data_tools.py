from __future__ import annotations
import io
import pandas as pd
from typing import Any, Dict, List


def load_dataframe(dataset_text: str) -> pd.DataFrame:
    """
    Load a dataframe from raw text while being tolerant of messy CSV uploads.

    - First, try delimiter inference (handles comma/semicolon/tab, etc.).
    - If that fails because of inconsistent rows, fall back to skipping bad lines.
    """
    buffer = io.StringIO(dataset_text)
    try:
        # sep=None triggers python engine to sniff the delimiter
        return pd.read_csv(buffer, sep=None, engine="python")
    except Exception:
        buffer.seek(0)
        return pd.read_csv(buffer, on_bad_lines="skip")


def dataset_overview(dataset_text: str) -> Dict[str, Any]:
    df = load_dataframe(dataset_text)
    return {
        "rows": len(df),
        "columns": list(df.columns),
        "dtypes": df.dtypes.astype(str).to_dict(),
        "preview": df.head(5).to_dict(orient="records"),
    }


def basic_statistics(dataset_text: str) -> Dict[str, Any]:
    df = load_dataframe(dataset_text)
    numeric_cols = df.select_dtypes(include="number")
    stats = numeric_cols.describe().to_dict()
    return {"numeric_summary": stats}


def column_value_counts(dataset_text: str, max_cols: int = 3) -> Dict[str, Any]:
    df = load_dataframe(dataset_text)
    counts: Dict[str, List] = {}
    for col in df.columns[:max_cols]:
        counts[col] = df[col].value_counts().head(5).to_dict()
    return {"value_counts": counts}


