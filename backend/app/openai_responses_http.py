from __future__ import annotations

import json
from typing import Any, AsyncIterator, Dict, Optional

import httpx


OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses"


class OpenAIResponsesHTTPError(RuntimeError):
    def __init__(self, message: str, *, status_code: int | None = None, body: str | None = None) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.body = body


def _auth_headers(api_key: str) -> Dict[str, str]:
    return {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }


async def responses_create(
    *,
    api_key: str,
    payload: Dict[str, Any],
    timeout_s: float = 300.0,
) -> Dict[str, Any]:
    """
    Direct HTTP call to the OpenAI Responses API.
    Reference: https://platform.openai.com/docs/api-reference/responses
    
    Note: Code Interpreter and reasoning models can take several minutes.
    Default timeout increased to 300s (5 minutes).
    """
    # Use separate timeouts for connect vs read to handle long-running operations
    timeout = httpx.Timeout(timeout_s, connect=30.0)
    async with httpx.AsyncClient(timeout=timeout) as client:
        r = await client.post(OPENAI_RESPONSES_URL, headers=_auth_headers(api_key), json=payload)
        if r.status_code >= 400:
            raise OpenAIResponsesHTTPError(
                f"OpenAI Responses API error: HTTP {r.status_code}",
                status_code=r.status_code,
                body=r.text,
            )
        return r.json()


async def responses_stream(
    *,
    api_key: str,
    payload: Dict[str, Any],
    timeout_s: float = 300.0,
) -> AsyncIterator[Dict[str, Any]]:
    """
    Streaming HTTP call to the OpenAI Responses API (SSE).
    Yields parsed JSON events where each event is the `data: {...}` payload.
    
    Note: Code Interpreter and reasoning models can take several minutes.
    Default timeout increased to 300s (5 minutes).
    """
    headers = _auth_headers(api_key)
    # Explicitly request SSE for realtime streaming.
    headers["Accept"] = "text/event-stream"
    # Use separate timeouts: quick connect, long read for streaming
    timeout = httpx.Timeout(timeout_s, connect=30.0)
    async with httpx.AsyncClient(timeout=timeout) as client:
        async with client.stream("POST", OPENAI_RESPONSES_URL, headers=headers, json=payload) as r:
            if r.status_code >= 400:
                text = await r.aread()
                raise OpenAIResponsesHTTPError(
                    f"OpenAI Responses API stream error: HTTP {r.status_code} body={text.decode('utf-8', errors='replace')[:800]}",
                    status_code=r.status_code,
                    body=text.decode("utf-8", errors="replace"),
                )
            # SSE framing: events are separated by a blank line. Data may be split across multiple lines.
            event_type: str | None = None
            data_lines: list[str] = []

            async for line in r.aiter_lines():
                # blank line => dispatch
                if line == "":
                    if not data_lines:
                        event_type = None
                        continue
                    data = "\n".join(data_lines).strip()
                    data_lines = []
                    if data == "[DONE]":
                        return
                    try:
                        evt = json.loads(data)
                    except Exception:
                        event_type = None
                        continue
                    if isinstance(evt, dict):
                        # Some SSE implementations also provide "event:"; keep it if present.
                        if event_type and "type" not in evt:
                            evt["type"] = event_type
                        yield evt
                    event_type = None
                    continue

                # SSE fields
                if line.startswith("event:"):
                    event_type = line[len("event:") :].strip() or event_type
                    continue
                if line.startswith("data:"):
                    data_lines.append(line[len("data:") :].lstrip())
                    continue
                # ignore other fields (id:, retry:, comments)
                continue


