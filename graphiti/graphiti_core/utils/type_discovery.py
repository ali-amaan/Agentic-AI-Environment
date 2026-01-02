import logging
from typing import Any

from pydantic import BaseModel, Field

from graphiti_core.llm_client import LLMClient
from graphiti_core.nodes import EpisodicNode
from graphiti_core.prompts.models import Message

logger = logging.getLogger(__name__)


class DiscoveredEntityType(BaseModel):
    """Discovered entity type from data analysis."""

    name: str = Field(..., description='Name of the entity type')
    description: str = Field(..., description='Description of what this entity type represents')
    examples: list[str] = Field(default_factory=list, description='Example entities of this type')


class DiscoveredEdgeType(BaseModel):
    """Discovered edge type from data analysis."""

    name: str = Field(..., description='Name of the relationship type in SCREAMING_SNAKE_CASE')
    description: str = Field(..., description='Description of what this relationship represents')
    source_types: list[str] = Field(
        default_factory=list, description='Types of entities that can be the source'
    )
    target_types: list[str] = Field(
        default_factory=list, description='Types of entities that can be the target'
    )
    examples: list[str] = Field(default_factory=list, description='Example relationships of this type')


class DiscoveredTypes(BaseModel):
    """Discovered entity and edge types from data analysis."""

    entity_types: list[DiscoveredEntityType] = Field(
        default_factory=list, description='Discovered entity types'
    )
    edge_types: list[DiscoveredEdgeType] = Field(
        default_factory=list, description='Discovered edge types'
    )


async def discover_types(
    llm_client: LLMClient,
    episodes: list[EpisodicNode],
    existing_entity_types: list[dict[str, Any]] | None = None,
    existing_edge_types: list[dict[str, Any]] | None = None,
    max_episodes: int = 10,
) -> DiscoveredTypes:
    """
    Discover entity and edge types by analyzing episode content.

    This function uses an LLM to analyze the provided episodes and suggest
    contextual entity types and relationship types that would be appropriate
    for the dataset.

    Args:
        llm_client: The LLM client to use for type discovery
        episodes: List of episodes to analyze
        existing_entity_types: Optional list of existing entity type definitions
        existing_edge_types: Optional list of existing edge type definitions
        max_episodes: Maximum number of episodes to analyze (default: 10)

    Returns:
        DiscoveredTypes object containing suggested entity and edge types
    """
    if not episodes:
        logger.warning('No episodes provided for type discovery')
        return DiscoveredTypes()

    # Limit the number of episodes to analyze
    episodes_to_analyze = episodes[:max_episodes]

    # Prepare episode content for analysis
    episode_contents = [ep.content for ep in episodes_to_analyze]
    episode_summaries = '\n\n---\n\n'.join(
        [f'Episode {i+1}:\n{content[:500]}...' if len(content) > 500 else f'Episode {i+1}:\n{content}' 
         for i, content in enumerate(episode_contents)]
    )

    existing_types_context = ''
    if existing_entity_types:
        existing_types_context += '\n\nExisting Entity Types:\n'
        for et in existing_entity_types:
            existing_types_context += f"- {et.get('name', 'Unknown')}: {et.get('description', '')}\n"

    if existing_edge_types:
        existing_types_context += '\n\nExisting Edge Types:\n'
        for et in existing_edge_types:
            existing_types_context += f"- {et.get('name', 'Unknown')}: {et.get('description', '')}\n"

    messages = [
        Message(
            role='system',
            content='You are an expert knowledge graph architect. Your task is to analyze data and discover '
            'the most appropriate entity types and relationship types that would best represent the information '
            'in a knowledge graph. Focus on creating contextual, domain-specific types rather than generic ones.',
        ),
        Message(
            role='user',
            content=f"""
Analyze the following episodes and discover the most appropriate entity types and relationship types for this dataset.

<EPISODES TO ANALYZE>
{episode_summaries}
</EPISODES TO ANALYZE>
{existing_types_context}

Your task:
1. **Entity Type Discovery**: Identify 5-15 distinct entity types that would best categorize the entities mentioned in these episodes. 
   - Focus on domain-specific types (e.g., "Product", "Customer", "Order" for e-commerce; "ResearchPaper", "Author", "Institution" for academic)
   - Avoid overly generic types like "Entity", "Thing", "Object" unless truly necessary
   - Each type should have a clear, specific purpose
   - Provide 2-3 example entity names for each type

2. **Relationship Type Discovery**: Identify a comprehensive set of relationship types that capture the meaningful connections between entities.
   - Use SCREAMING_SNAKE_CASE for relationship names (e.g., WORKS_AT, FOUNDED, LOCATED_IN)
   - **CRITICAL**: Focus EXCLUSIVELY on domain-specific relationships (e.g., PURCHASED, REVIEWED, COLLABORATED_WITH)
   - **FORBIDDEN**: NEVER suggest generic relationships like "RELATES_TO", "CONNECTED_TO", "ASSOCIATED_WITH", "HAS_MEMBER", or "MENTIONS"
   - **MANDATORY**: Every relationship type MUST be contextual and specific to the domain
   - **CONTEXTUAL RICHNESS**: Create relationship types that are richly contextual and capture the nuanced nature of relationships in this dataset
   - Analyze the episodes to understand what types of relationships actually exist in this dataset
   - Create types that are specific enough to be meaningful: distinguish between "FOUNDED", "CO_FOUNDED", "ACQUIRED", "INVESTED_IN" based on context
   - Specify which entity types can be sources and targets for each relationship
   - Provide 1-2 example relationships for each type
   - If you cannot determine a specific relationship type, analyze the content more deeply rather than using a generic type
   - **IMPORTANT**: Create a diverse set of relationship types that capture the full richness of relationships in the dataset

3. **Contextual Richness**: The types should be richly contextual to THIS specific dataset. 
   - If the data is about business transactions, create types like "Transaction", "Invoice", "Payment"
   - If the data is about social networks, create types like "User", "Post", "Comment", "Like"
   - If the data is about research, create types like "Publication", "Experiment", "Hypothesis"
   - Make types specific enough to be meaningful but general enough to apply across the dataset

4. **Avoid Duplication**: Don't suggest types that already exist in the existing types list above.

Return a structured list of discovered entity types and edge types that would best represent this knowledge domain.
""",
        ),
    ]

    try:
        response = await llm_client.generate_response(
            messages,
            response_model=DiscoveredTypes,
            max_tokens=4096,
            prompt_name='type_discovery.discover_types',
        )
        discovered = DiscoveredTypes(**response)
        logger.info(
            f'Discovered {len(discovered.entity_types)} entity types and '
            f'{len(discovered.edge_types)} edge types from {len(episodes_to_analyze)} episodes'
        )
        return discovered
    except Exception as e:
        logger.error(f'Error during type discovery: {e}')
        # Return empty discovery on error
        return DiscoveredTypes()

