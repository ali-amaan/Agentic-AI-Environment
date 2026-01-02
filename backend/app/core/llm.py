"""LLM service for OpenAI Responses API interactions."""

from __future__ import annotations

import logging
from textwrap import dedent
from typing import Any, AsyncIterator, Dict, Iterable, Optional, TYPE_CHECKING

from ..config import get_settings
from ..openai_responses_http import OpenAIResponsesHTTPError, responses_create, responses_stream

if TYPE_CHECKING:
    from .messaging import MessagingService

logger = logging.getLogger(__name__)


class LLMService:
    """
    Service for interacting with OpenAI's Responses API.
    
    Handles all LLM-related operations including streaming, error handling,
    and response extraction. This service is stateless and can be shared
    across stage implementations.
    """

    def __init__(self, messaging: "MessagingService", reasoning_effort: str | None = None) -> None:
        """
        Initialize the LLM service.
        
        Args:
            messaging: MessagingService for emitting status updates and traces
            reasoning_effort: Optional per-request reasoning effort override ("low", "medium", "high")
        """
        self._messaging = messaging
        self._settings = get_settings()
        self._api_key: str | None = self._settings.openai_api_key
        self._reasoning_effort = reasoning_effort

    def _truncate(self, text: str, limit: int = 4000) -> str:
        """Truncate text to a maximum length with ellipsis."""
        if len(text) <= limit:
            return text
        return text[: limit - 3] + "..."

    def _maybe_add_responses_tuning(self, request: Dict[str, Any]) -> Dict[str, Any]:
        """
        Add optional GPT-5 Responses API tuning knobs if configured.
        
        Per OpenAI Responses API docs:
        - reasoning.effort: controls reasoning depth ("low", "medium", "high")
        - reasoning.summary: "auto" enables reasoning_summary streaming events
        """
        # Use per-request reasoning effort if provided, otherwise fall back to settings
        effort = self._reasoning_effort or getattr(self._settings, "openai_reasoning_effort", None)
        summary_mode = getattr(self._settings, "openai_summary", None)
        
        reasoning: Dict[str, Any] = {}
        if effort:
            reasoning["effort"] = effort
        if summary_mode:
            reasoning["summary"] = summary_mode
        if reasoning:
            request["reasoning"] = reasoning
        
        return request

    def _summary_enabled(self) -> bool:
        """Check if app-level summarization is enabled."""
        return str(getattr(self._settings, "openai_summary", "")).lower() == "auto"

    def _extract_output_text(self, response: Any) -> str:
        """
        Best-effort extraction of text from a Responses API response object.
        """
        if response is None:
            return ""
        out = getattr(response, "output_text", None)
        if isinstance(out, str):
            return out
        # Fallback: traverse response.output[*].content[*].text
        output_items: Iterable[Any] = getattr(response, "output", None) or []
        parts: list[str] = []
        for item in output_items:
            content = getattr(item, "content", None) or []
            for c in content:
                c_type = getattr(c, "type", None) if not isinstance(c, dict) else c.get("type")
                if c_type in ("output_text", "text"):
                    text = getattr(c, "text", None) if not isinstance(c, dict) else c.get("text")
                    if isinstance(text, str) and text:
                        parts.append(text)
        return "".join(parts)

    def _extract_event_delta_text(self, event: Dict[str, Any]) -> str:
        """
        Extract a text delta from a Responses streaming event.
        """
        delta = event.get("delta")
        if isinstance(delta, str):
            return delta
        if isinstance(delta, dict):
            t = delta.get("text") or delta.get("content")
            return t if isinstance(t, str) else ""
        t2 = event.get("text") or event.get("content")
        return t2 if isinstance(t2, str) else ""

    def _extract_summary_text(self, response: Any) -> str:
        """
        Best-effort extraction of auto-summary text from a Responses API response object.
        """
        if response is None:
            return ""
        summary = getattr(response, "summary", None)
        if isinstance(summary, str):
            return summary
        if isinstance(summary, list):
            parts: list[str] = []
            for s in summary:
                if isinstance(s, str):
                    parts.append(s)
                elif isinstance(s, dict):
                    t = s.get("text") or s.get("content")
                    if isinstance(t, str) and t:
                        parts.append(t)
                else:
                    t = getattr(s, "text", None) or getattr(s, "content", None)
                    if isinstance(t, str) and t:
                        parts.append(t)
            return "\n".join(parts).strip()
        # Fallback: look for a summary content block in output.
        output_items: Iterable[Any] = getattr(response, "output", None) or []
        parts2: list[str] = []
        for item in output_items:
            content = getattr(item, "content", None) or []
            for c in content:
                c_type = getattr(c, "type", None) if not isinstance(c, dict) else c.get("type")
                if c_type in ("summary", "output_summary"):
                    text = getattr(c, "text", None) if not isinstance(c, dict) else c.get("text")
                    if isinstance(text, str) and text:
                        parts2.append(text)
        return "\n".join(parts2).strip()

    def _build_responses_payload(
        self, prompt: str, *, stream: bool, temperature: float
    ) -> Dict[str, Any]:
        """Build the payload for OpenAI Responses API."""
        payload: Dict[str, Any] = dict(
            model=self._settings.openai_model,
            input=[
                {
                    "role": "system",
                    "content": [
                        {
                            "type": "input_text",
                            "text": "Be concise, cite the provided dataset context, and be transparent about uncertainty.",
                        }
                    ],
                },
                {"role": "user", "content": [{"type": "input_text", "text": prompt}]},
            ],
            stream=stream,
            temperature=temperature,
        )
        return self._maybe_add_responses_tuning(payload)

    def _build_summary_prompt(self, answer_text: str) -> str:
        """Build prompt for summarizing an answer."""
        bounded = self._truncate((answer_text or "").strip(), limit=9000)
        return dedent(
            f"""
            Create a concise activity-log summary of the assistant answer below.
            - 3-6 bullets max
            - Prefer concrete numbers/fields where present
            - No preamble, just bullets

            Assistant answer:
            {bounded}
            """
        ).strip()

    def _fallback_response(self, prompt: str, reason: str | None, columns: list) -> str:
        """Generate a fallback response when LLM is unavailable."""
        cols = ", ".join(columns) or "no columns detected"
        reason_line = f"\n            Reason: {reason}\n" if reason else "\n"
        return dedent(
            f"""
            [Local simulation] Unable to reach OpenAI. Based on the dataset, I see columns: {cols}.
            {reason_line}
            Prompt received: {prompt[:500]}
            """
        ).strip()

    async def _stream_summary_to_logs(self, answer_text: str) -> None:
        """Stream a summary into the Activity log panel."""
        if not self._api_key:
            return
        if not (answer_text or "").strip():
            return
        prompt = self._build_summary_prompt(answer_text)
        req = self._build_responses_payload(prompt, stream=True, temperature=0.2)
        req.pop("reasoning", None)

        log_id = await self._messaging.log_start("llm_summary", agent="assistant")
        try:
            async for event in responses_stream(api_key=self._api_key, payload=req):
                et = event.get("type")
                if et == "response.output_text.delta":
                    delta = event.get("delta") or ""
                    if delta:
                        await self._messaging.log_delta(log_id, delta, agent="assistant")
                elif et in ("response.error", "error"):
                    break
                elif et == "response.completed":
                    break
        except Exception:
            pass
        finally:
            await self._messaging.log_end(log_id, agent="assistant")

    async def call(
        self,
        prompt: str,
        temperature: float = 1.0,
        fallback_columns: list | None = None,
    ) -> str:
        """
        Call OpenAI if available, otherwise return a deterministic fallback.
        
        Args:
            prompt: The prompt to send to the LLM
            temperature: Sampling temperature
            fallback_columns: Column names to include in fallback response
            
        Returns:
            The LLM response text
        """
        fallback_cols = fallback_columns or []
        
        await self._messaging.emit_status(
            agent="assistant",
            status="thinking",
            label="Thinking",
            details="Generating response...",
        )
        await self._messaging.emit_trace(
            agent="assistant",
            kind="prompt",
            title="LLM prompt",
            content=prompt,
            meta={"temperature": temperature},
        )
        
        if not self._api_key:
            await self._messaging.stream_log(
                "llm_fallback",
                "OpenAI not configured (OPENAI_API_KEY missing). Using local fallback.",
                agent="system",
            )
            result = self._fallback_response(prompt, "OPENAI_API_KEY missing", fallback_cols)
            await self._messaging.emit_status(agent="assistant", status="done", label="Answered")
            return result

        try:
            request = self._build_responses_payload(prompt, stream=False, temperature=temperature)

            await self._messaging.emit_trace(
                agent="assistant",
                kind="api_request",
                title="OpenAI Responses request",
                content=None,
                meta={
                    "model": request.get("model"),
                    "stream": False,
                    "has_temperature": True,
                    "reasoning_effort": getattr(self._settings, "openai_reasoning_effort", None),
                    "verbosity": getattr(self._settings, "openai_verbosity", None),
                    "summary": getattr(self._settings, "openai_summary", None),
                },
            )
            logger.info(
                "OpenAI Responses request: model=%s stream=%s",
                request.get("model"),
                False,
            )
            
            response = await responses_create(api_key=self._api_key, payload=request)
            result = self._extract_output_text(response)
            summary_text = self._extract_summary_text(response)
            
            await self._messaging.emit_trace(
                agent="assistant",
                kind="api_response",
                title="OpenAI Responses response",
                content=None,
                meta={
                    "id": getattr(response, "id", None),
                    "model": getattr(response, "model", None) or request.get("model"),
                },
            )
            
            if summary_text:
                await self._messaging.stream_log("llm_summary", summary_text, agent="assistant")
            elif self._summary_enabled():
                await self._stream_summary_to_logs(result)
                
            await self._messaging.emit_status(agent="assistant", status="done", label="Answered")
            return result

        except OpenAIResponsesHTTPError as e:
            msg = f"OpenAI Responses HTTP error: {str(e)}"
            logger.exception("OpenAI request failed: %s", msg)
            await self._messaging.stream_log("llm_fallback", f"{msg}. Using local fallback.", agent="system")
            await self._messaging.emit_trace(
                agent="assistant",
                kind="error",
                title="LLM error",
                content=msg,
                meta={"status_code": e.status_code, "body": self._truncate(e.body or "", 1500)},
            )
            await self._messaging.emit_status(agent="assistant", status="error", label="LLM error", details=msg)
            return self._fallback_response(prompt, msg, fallback_cols)

        except Exception as e:
            msg = f"Unexpected error ({type(e).__name__}): {str(e)}"
            logger.exception("OpenAI request failed: %s", msg)
            await self._messaging.stream_log("llm_fallback", f"{msg}. Using local fallback.", agent="system")
            await self._messaging.emit_trace(agent="assistant", kind="error", title="LLM error", content=msg)
            await self._messaging.emit_status(agent="assistant", status="error", label="LLM error", details=msg)
            return self._fallback_response(prompt, msg, fallback_cols)

    async def stream(
        self,
        prompt: str,
        temperature: float = 1.0,
        fallback_columns: list | None = None,
    ) -> AsyncIterator[str]:
        """
        Yield model output incrementally if possible.
        
        Args:
            prompt: The prompt to send to the LLM
            temperature: Sampling temperature
            fallback_columns: Column names to include in fallback response
            
        Yields:
            Text chunks from the LLM response
        """
        fallback_cols = fallback_columns or []
        
        await self._messaging.emit_status(
            agent="assistant",
            status="thinking",
            label="Thinking",
            details="Generating response...",
        )
        await self._messaging.emit_trace(
            agent="assistant",
            kind="prompt",
            title="LLM prompt",
            content=prompt,
            meta={"temperature": temperature, "stream": True},
        )
        
        if not self._api_key:
            await self._messaging.stream_log(
                "llm_fallback",
                "OpenAI not configured (OPENAI_API_KEY missing). Using local fallback.",
                agent="system",
            )
            yield self._fallback_response(prompt, "OPENAI_API_KEY missing", fallback_cols)
            await self._messaging.emit_status(agent="assistant", status="done", label="Answered")
            return

        request = self._build_responses_payload(prompt, stream=True, temperature=temperature)

        async def _iter_stream(req: Dict[str, Any]) -> AsyncIterator[str]:
            seen = 0
            reasoning_summary_mid: Optional[str] = None
            async for event in responses_stream(api_key=self._api_key, payload=req):
                et = event.get("type")
                if seen < 5:
                    seen += 1
                    await self._messaging.emit_trace(
                        agent="assistant",
                        kind="api_stream_event",
                        title="OpenAI stream event (sample)",
                        content=None,
                        meta={"type": et, "keys": sorted(list(event.keys()))[:20]},
                    )
                if et == "response.created":
                    resp = event.get("response") or {}
                    await self._messaging.emit_trace(
                        agent="assistant",
                        kind="api_stream_started",
                        title="OpenAI Responses stream started",
                        content=None,
                        meta={"id": resp.get("id"), "model": req.get("model")},
                    )
                elif et == "response.output_text.delta":
                    delta = self._extract_event_delta_text(event)
                    if delta:
                        yield delta
                # Reasoning Summary Streaming
                elif et == "response.reasoning_summary_part.added":
                    logger.info("Received reasoning_summary_part.added event")
                    reasoning_summary_mid = await self._messaging.chat_start(sender="assistant")
                    await self._messaging.chat_delta(
                        reasoning_summary_mid, "**Thinking summary:**\n\n", sender="assistant"
                    )
                elif et == "response.reasoning_summary_text.delta":
                    delta = event.get("delta") or ""
                    if delta and reasoning_summary_mid:
                        await self._messaging.chat_delta(reasoning_summary_mid, delta, sender="assistant")
                elif et == "response.reasoning_summary_text.done":
                    if reasoning_summary_mid:
                        await self._messaging.chat_end(reasoning_summary_mid, sender="assistant")
                        full_text = event.get("text") or ""
                        if full_text:
                            await self._messaging.stream_log("reasoning_summary", full_text, agent="assistant")
                        reasoning_summary_mid = None
                elif et == "response.reasoning_summary_part.done":
                    if reasoning_summary_mid:
                        await self._messaging.chat_end(reasoning_summary_mid, sender="assistant")
                        part = event.get("part") or {}
                        full_text = part.get("text") or ""
                        if full_text:
                            await self._messaging.stream_log("reasoning_summary", full_text, agent="assistant")
                        reasoning_summary_mid = None
                elif et in ("response.error", "error"):
                    raise OpenAIResponsesHTTPError("Responses stream error", body=str(event))
                elif et == "response.completed":
                    resp = event.get("response") or {}
                    await self._messaging.emit_trace(
                        agent="assistant",
                        kind="api_stream_completed",
                        title="OpenAI Responses stream completed",
                        content=None,
                        meta={"id": resp.get("id"), "model": resp.get("model") or req.get("model")},
                    )
                    completed_summary = self._extract_summary_text(resp)
                    if completed_summary:
                        await self._messaging.stream_log("llm_summary", completed_summary, agent="assistant")

        try:
            await self._messaging.emit_trace(
                agent="assistant",
                kind="api_request",
                title="OpenAI Responses request",
                content=None,
                meta={
                    "model": request.get("model"),
                    "stream": True,
                    "reasoning": request.get("reasoning"),
                },
            )
            logger.info(
                "OpenAI Responses request: model=%s stream=%s",
                request.get("model"),
                True,
            )
            async for chunk in _iter_stream(request):
                yield chunk
            await self._messaging.emit_status(agent="assistant", status="done", label="Answered")
            return

        except OpenAIResponsesHTTPError as e:
            body_snip = self._truncate(e.body or "", 800)
            msg = f"OpenAI streaming request failed: {str(e)}"
            logger.exception("OpenAI streaming request failed: %s", msg)
            await self._messaging.stream_log(
                "llm_fallback",
                f"{msg}\n\nOpenAI error body (truncated):\n{body_snip}\n\nUsing local fallback.",
                agent="system",
            )
            await self._messaging.emit_trace(
                agent="assistant",
                kind="error",
                title="LLM stream error",
                content=msg,
                meta={"status_code": e.status_code, "body": self._truncate(e.body or "", 1500)},
            )
            await self._messaging.emit_status(agent="assistant", status="error", label="LLM error", details=msg)
            yield self._fallback_response(prompt, msg, fallback_cols)
            return

        except Exception as e:
            msg = f"Unexpected error ({type(e).__name__}): {str(e)}"
            logger.exception("OpenAI streaming request failed: %s", msg)
            await self._messaging.stream_log("llm_fallback", f"{msg}. Using local fallback.", agent="system")
            await self._messaging.emit_trace(agent="assistant", kind="error", title="LLM stream error", content=msg)
            await self._messaging.emit_status(agent="assistant", status="error", label="LLM error", details=msg)
            yield self._fallback_response(prompt, msg, fallback_cols)

    async def stream_to_chat(
        self,
        prompt: str,
        sender: str = "assistant",
        temperature: float = 1.0,
        fallback_columns: list | None = None,
    ) -> str:
        """
        Stream LLM output into a single chat message.
        
        Args:
            prompt: The prompt to send to the LLM
            sender: The message sender identifier
            temperature: Sampling temperature
            fallback_columns: Column names to include in fallback response
            
        Returns:
            The complete response text
        """
        mid = await self._messaging.chat_start(sender=sender)
        full: list[str] = []
        async for chunk in self.stream(prompt, temperature=temperature, fallback_columns=fallback_columns):
            full.append(chunk)
            await self._messaging.chat_delta(mid, chunk, sender=sender)
        await self._messaging.chat_end(mid, sender=sender)
        result = "".join(full)
        
        if self._summary_enabled():
            await self._stream_summary_to_logs(result)
        return result

