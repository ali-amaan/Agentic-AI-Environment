"""Stage 1: Stateless Reactive Chatbot implementation.

This stage implements a simple reactive chatbot that responds to user queries
using the provided dataset context. It represents Sheridan Level 1 autonomy.

The implementation is self-contained and only depends on the core services
layer for LLM and messaging functionality.
"""

from __future__ import annotations

from textwrap import dedent
from typing import TYPE_CHECKING

from ...core import StageContext, StageProtocol
from ...core.data import DataService
from ...core.llm import LLMService
from ...core.messaging import MessagingService

if TYPE_CHECKING:
    pass


class Stage1Reactive(StageProtocol):
    """
    Stateless reactive chatbot implementation.
    
    This stage processes user queries by grounding responses in the provided
    dataset context. It does not maintain conversation history or perform
    complex reasoning - it simply reacts to the current query.
    
    Sheridan Level: 1 (Computer offers no assistance)
    In practice: The system provides data-grounded responses but requires
    user initiative for each interaction.
    """

    def __init__(self, context: StageContext) -> None:
        """
        Initialize Stage 1 with the execution context.
        
        Args:
            context: Contains session data, services, and configuration
        """
        super().__init__(context)
        self._final_report: str = ""
        
        # Initialize services
        self._data = DataService(context.dataset_text)
        self._messaging = MessagingService(
            manager=context.manager,
            session_id=context.session_id,
            stage=context.stage,
            run_id=context.run_id,
            traces_enabled=context.traces_enabled,
        )
        # Pass reasoning effort from context to LLMService
        self._llm = LLMService(self._messaging, reasoning_effort=context.effective_reasoning_effort)

    async def run(self, task: str) -> None:
        """
        Execute the reactive chatbot workflow.
        
        Args:
            task: The user's analysis task or query
        """
        await self._messaging.stream_log(
            "stage1_start",
            "Stage 1 reactive chatbot started.",
            agent="Stage1",
        )

        # Build the prompt with dataset context
        prompt = self._build_prompt(task)

        # Stream LLM response to chat
        result = await self._llm.stream_to_chat(
            prompt,
            sender="assistant",
            fallback_columns=self._data.columns,
        )

        self._final_report = result

        await self._messaging.stream_log(
            "stage1_complete",
            "Stage 1 complete.",
            agent="Stage1",
        )

    def _build_prompt(self, task: str) -> str:
        """
        Build the prompt for the reactive chatbot.
        
        Args:
            task: The user's analysis task
            
        Returns:
            Formatted prompt string
        """
        has_dataset = bool(self._data.dataset_text.strip())
        
        if has_dataset:
            dataset_ctx = self._data.context()
            return dedent(
                f"""
                You are a reactive analyst working strictly from the provided dataset context.

                Task: {task}

                {dataset_ctx}

                Requirements:
                - Answer using only what is supported by the dataset context above (preview/snippet/stats).
                - If something cannot be concluded from the provided data, say so explicitly.
                - Provide a concise response with 3-6 bullets and include 1-2 concrete examples from the preview/snippet when possible.
                """
            ).strip()
        else:
            # No dataset provided - respond as a general assistant
            return dedent(
                f"""
                You are a helpful AI assistant. The user has not provided any dataset context for this session.

                Task: {task}

                Requirements:
                - Respond helpfully to the user's request using your general knowledge.
                - If the task appears to require data analysis, politely explain that no dataset has been loaded and suggest the user mount a dataset first.
                - Be concise and provide actionable guidance where possible.
                """
            ).strip()

