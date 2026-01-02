"""
Copyright 2024, Zep Software, Inc.

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
"""

import logging
from typing import Dict, Set

logger = logging.getLogger(__name__)

# Mapping of common relationship type variations to canonical types
# This ensures consistency across the knowledge graph
RELATIONSHIP_TYPE_NORMALIZATION: Dict[str, str] = {
    # Employment variations
    'EMPLOYED_BY': 'WORKS_AT',
    'EMPLOYS': 'WORKS_AT',  # Reverse direction
    'WORKED_AT': 'WORKS_AT',
    'WORKING_AT': 'WORKS_AT',
    'EMPLOYMENT': 'WORKS_AT',
    
    # Ownership variations
    'OWNED_BY': 'OWNS',  # Reverse direction
    'OWNERSHIP': 'OWNS',
    'POSSESSES': 'OWNS',
    'HOLDS': 'OWNS',
    
    # Location variations
    'LOCATED_AT': 'LOCATED_IN',
    'BASED_IN': 'LOCATED_IN',
    'RESIDES_IN': 'LOCATED_IN',
    'LIVES_IN': 'LOCATED_IN',
    
    # Management variations
    'MANAGED_BY': 'MANAGES',  # Reverse direction
    'LEADS': 'MANAGES',
    'DIRECTS': 'MANAGES',
    'SUPERVISES': 'MANAGES',
    
    # Reporting variations
    'REPORTS_TO': 'REPORTS_TO',  # Already canonical
    'SUPERVISED_BY': 'REPORTS_TO',
    'UNDER': 'REPORTS_TO',
    
    # Purchase variations
    'BOUGHT': 'PURCHASED',
    'ACQUIRED': 'PURCHASED',  # Can also be separate, but normalize common cases
    'BOUGHT_FROM': 'PURCHASED',
    
    # Founding variations
    'CREATED': 'FOUNDED',
    'ESTABLISHED': 'FOUNDED',
    'STARTED': 'FOUNDED',
    'LAUNCHED': 'FOUNDED',
    
    # Collaboration variations
    'PARTNERS_WITH': 'COLLABORATED_WITH',
    'WORKS_WITH': 'COLLABORATED_WITH',
    'TEAMED_WITH': 'COLLABORATED_WITH',
    
    # Review variations
    'RATED': 'REVIEWED',
    'EVALUATED': 'REVIEWED',
    'ASSESSED': 'REVIEWED',
    
    # Citation variations
    'CITES': 'CITED_BY',  # Reverse direction
    'REFERENCES': 'CITED_BY',
    'QUOTES': 'CITED_BY',
    
    # Social variations
    'FRIEND_OF': 'FRIENDS_WITH',
    'CONNECTED_TO': 'FRIENDS_WITH',  # When used in social context
    'FOLLOWED_BY': 'FOLLOWS',  # Reverse direction
}


def normalize_relationship_type(
    relation_type: str,
    existing_types: Set[str] | None = None,
) -> str:
    """
    Normalize a relationship type to ensure consistency.
    
    This function:
    1. Normalizes common variations to canonical types
    2. Checks against existing types to reuse them when possible
    3. Returns the most appropriate consistent type
    
    Args:
        relation_type: The relationship type to normalize
        existing_types: Set of existing relationship types in the graph
        
    Returns:
        Normalized relationship type
    """
    if not relation_type:
        return relation_type
    
    # Normalize to uppercase and strip whitespace
    normalized = relation_type.upper().strip()
    
    # First, check if it's a known variation that should be normalized
    if normalized in RELATIONSHIP_TYPE_NORMALIZATION:
        canonical = RELATIONSHIP_TYPE_NORMALIZATION[normalized]
        logger.debug(f'Normalized relationship type "{normalized}" to "{canonical}"')
        normalized = canonical
    
    # If we have existing types, try to find a similar one to reuse
    if existing_types:
        # Exact match - reuse it
        if normalized in existing_types:
            return normalized
        
        # Check for semantic similarity (simple word matching)
        normalized_words = set(normalized.split('_'))
        best_match = None
        best_score = 0
        
        for existing_type in existing_types:
            existing_words = set(existing_type.split('_'))
            # Calculate simple overlap score
            overlap = len(normalized_words & existing_words)
            total_words = len(normalized_words | existing_words)
            score = overlap / total_words if total_words > 0 else 0
            
            # If significant overlap (>= 50%), consider it a match
            if score >= 0.5 and score > best_score:
                best_match = existing_type
                best_score = score
        
        if best_match:
            logger.info(
                f'Reusing existing relationship type "{best_match}" instead of "{normalized}" '
                f'(similarity: {best_score:.2f})'
            )
            return best_match
    
    return normalized


def get_relationship_type_synonyms(relation_type: str) -> Set[str]:
    """
    Get all known synonyms/variations for a relationship type.
    
    Args:
        relation_type: The canonical relationship type
        
    Returns:
        Set of all known variations including the canonical type
    """
    canonical = relation_type.upper().strip()
    synonyms = {canonical}
    
    # Find all variations that map to this canonical type
    for variation, canonical_type in RELATIONSHIP_TYPE_NORMALIZATION.items():
        if canonical_type == canonical:
            synonyms.add(variation)
    
    return synonyms

