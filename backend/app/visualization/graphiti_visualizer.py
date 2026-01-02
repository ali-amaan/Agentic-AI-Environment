"""Helper functions to query and visualize Graphiti knowledge graphs.

This module provides utilities to:
1. Query Graphiti knowledge graph via MCP client
2. Convert Graphiti data to Plotly interactive graph format
3. Create interactive visualizations of the knowledge graph

Usage:
    # In Code Interpreter or as a standalone tool
    from app.visualization.graphiti_visualizer import query_and_visualize_graphiti
    
    # Query and visualize
    code = await query_and_visualize_graphiti(
        graphiti_client=client,
        node_query="*",
        fact_query="*",
        group_id="session_123"
    )
    
    # Execute the code in Code Interpreter to create interactive Plotly visualization
"""

from __future__ import annotations

import json
import logging
from typing import Any, Dict, List, Optional, Tuple

logger = logging.getLogger(__name__)


def query_graphiti_graph_data(
    nodes_response: Dict[str, Any],
    facts_response: Dict[str, Any],
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """
    Extract and format graph data from Graphiti MCP responses.
    
    Args:
        nodes_response: Response from search_nodes MCP call
        facts_response: Response from search_memory_facts MCP call
        
    Returns:
        Tuple of (nodes_list, edges_list) ready for visualization
    """
    nodes = []
    edges = []
    
    # Extract nodes from search_nodes response
    if nodes_response.get("success") and "nodes" in nodes_response.get("content", {}):
        node_list = nodes_response["content"]["nodes"]
        for node in node_list:
            nodes.append({
                "id": node.get("uuid", ""),
                "name": node.get("name", "Unknown"),
                "labels": node.get("labels", []),
                "summary": node.get("summary", ""),
                "group_id": node.get("group_id", ""),
                "attributes": node.get("attributes", {}),
            })
    elif "nodes" in nodes_response.get("content", []):
        # Alternative response format
        node_list = nodes_response["content"]["nodes"]
        for node in node_list:
            nodes.append({
                "id": node.get("uuid", ""),
                "name": node.get("name", "Unknown"),
                "labels": node.get("labels", []),
                "summary": node.get("summary", ""),
                "group_id": node.get("group_id", ""),
                "attributes": node.get("attributes", {}),
            })
    
    # Extract edges/facts from search_memory_facts response
    if facts_response.get("success") and "facts" in facts_response.get("content", {}):
        fact_list = facts_response["content"]["facts"]
        for fact in fact_list:
            # Extract source and target node UUIDs
            source_uuid = fact.get("source_node_uuid") or fact.get("source", {}).get("uuid", "")
            target_uuid = fact.get("target_node_uuid") or fact.get("target", {}).get("uuid", "")
            
            if source_uuid and target_uuid:
                edges.append({
                    "source": source_uuid,
                    "target": target_uuid,
                    "relationship": fact.get("relationship", "related_to"),
                    "summary": fact.get("summary", ""),
                    "attributes": fact.get("attributes", {}),
                })
    elif "facts" in facts_response.get("content", []):
        # Alternative response format
        fact_list = facts_response["content"]["facts"]
        for fact in fact_list:
            source_uuid = fact.get("source_node_uuid") or fact.get("source", {}).get("uuid", "")
            target_uuid = fact.get("target_node_uuid") or fact.get("target", {}).get("uuid", "")
            
            if source_uuid and target_uuid:
                edges.append({
                    "source": source_uuid,
                    "target": target_uuid,
                    "relationship": fact.get("relationship", "related_to"),
                    "summary": fact.get("summary", ""),
                    "attributes": fact.get("attributes", {}),
                })
    
    return nodes, edges


def generate_visualization_code(
    nodes: List[Dict[str, Any]],
    edges: List[Dict[str, Any]],
    title: str = "Knowledge Graph Visualization",
    layout: str = "force",
    node_size: int = 20,
    font_size: int = 12,
    height: int = 800,
) -> str:
    """
    Generate Python code to visualize a knowledge graph using Plotly (interactive).
    
    Args:
        nodes: List of node dictionaries with 'id', 'name', 'labels', etc.
        edges: List of edge dictionaries with 'source', 'target', 'relationship', etc.
        title: Title for the visualization
        layout: Graph layout algorithm ('force', 'circular', 'grid', 'random')
        node_size: Size of nodes in the visualization
        font_size: Font size for node labels
        height: Height of the plot in pixels
        
    Returns:
        Python code string that can be executed to create the interactive visualization
    """
    # Convert data to JSON strings for embedding in code
    nodes_json = json.dumps(nodes, indent=2)
    edges_json = json.dumps(edges, indent=2)
    
    code = f'''import plotly.graph_objects as go
import networkx as nx
import numpy as np

# Graph data
nodes_data = {nodes_json}
edges_data = {edges_json}

# Create NetworkX graph for layout calculation
G = nx.DiGraph()

# Add nodes with attributes
node_id_to_index = {{}}
for idx, node in enumerate(nodes_data):
    node_id = node['id']
    G.add_node(
        node_id,
        name=node.get('name', 'Unknown'),
        labels=node.get('labels', []),
        summary=node.get('summary', ''),
    )
    node_id_to_index[node_id] = idx

# Add edges with relationship labels
for edge in edges_data:
    source = edge['source']
    target = edge['target']
    if source in G and target in G:  # Only add if both nodes exist
        G.add_edge(
            source,
            target,
            relationship=edge.get('relationship', 'related_to'),
            summary=edge.get('summary', ''),
        )

# Calculate layout positions
if '{layout}' == 'force' or '{layout}' == 'spring':
    pos = nx.spring_layout(G, k=1.5, iterations=50, seed=42)
elif '{layout}' == 'circular':
    pos = nx.circular_layout(G)
elif '{layout}' == 'grid':
    pos = nx.spring_layout(G, k=1, iterations=30, seed=42)
elif '{layout}' == 'random':
    pos = nx.random_layout(G, seed=42)
else:
    pos = nx.spring_layout(G, k=1.5, iterations=50, seed=42)

# Prepare edge traces
edge_x = []
edge_y = []
edge_info = []

for edge in G.edges():
    x0, y0 = pos[edge[0]]
    x1, y1 = pos[edge[1]]
    edge_x.extend([x0, x1, None])
    edge_y.extend([y0, y1, None])
    relationship = G[edge[0]][edge[1]].get('relationship', 'related_to')
    edge_info.append(f"{{edge[0][:8]}} → {{edge[1][:8]}}: {{relationship}}")

edge_trace = go.Scatter(
    x=edge_x, y=edge_y,
    line=dict(width=2, color='#888'),
    hoverinfo='none',
    mode='lines',
    showlegend=False
)

# Prepare node traces with colors by entity type
node_x = []
node_y = []
node_text = []
node_colors = []
node_sizes = []
node_hovertext = []

for node_id in G.nodes():
    x, y = pos[node_id]
    node_x.append(x)
    node_y.append(y)
    
    node_info = G.nodes[node_id]
    name = node_info.get('name', 'Unknown')
    labels = node_info.get('labels', [])
    summary = node_info.get('summary', '')
    
    node_text.append(name)
    
    # Color by entity type
    labels_str = str(labels).lower()
    if 'person' in labels_str:
        node_colors.append('#FFB6C1')  # Light pink
        node_type = 'Person'
    elif 'organization' in labels_str:
        node_colors.append('#87CEEB')  # Sky blue
        node_type = 'Organization'
    elif 'concept' in labels_str:
        node_colors.append('#98FB98')  # Pale green
        node_type = 'Concept'
    elif 'metric' in labels_str:
        node_colors.append('#F0E68C')  # Khaki
        node_type = 'Metric'
    else:
        node_colors.append('#D3D3D3')  # Light gray
        node_type = 'Other'
    
    node_sizes.append({node_size})
    
    # Hover text with full information
    hover_text = "<b>" + name + "</b><br>"
    hover_text += "Type: " + node_type + "<br>"
    if labels:
        hover_text += "Labels: " + ", ".join(labels) + "<br>"
    if summary:
        summary_preview = summary[:100] + ("..." if len(summary) > 100 else "")
        hover_text += "Summary: " + summary_preview + "<br>"
    hover_text += "ID: " + node_id[:16] + "..."
    node_hovertext.append(hover_text)

node_trace = go.Scatter(
    x=node_x, y=node_y,
    mode='markers+text',
    hoverinfo='text',
    text=node_text,
    textposition="middle center",
    textfont=dict(size={font_size}, color='black'),
    hovertext=node_hovertext,
    marker=dict(
        showscale=False,
        color=node_colors,
        size=node_sizes,
        line=dict(width=2, color='black'),
        opacity=0.9
    ),
    showlegend=False
)

# Create figure
fig = go.Figure(data=[edge_trace, node_trace],
                layout=go.Layout(
                    title=dict(
                        text='{title}<br><sub>Nodes: {{len(G.nodes())}} | Edges: {{len(G.edges())}}</sub>',
                        x=0.5,
                        xanchor='center',
                        font=dict(size=20)
                    ),
                    titlefont_size=16,
                    showlegend=True,
                    hovermode='closest',
                    margin=dict(b=20, l=5, r=5, t=80),
                    annotations=[
                        dict(
                            text="Interactive Knowledge Graph - Hover over nodes for details, drag to explore",
                            showarrow=False,
                            xref="paper", yref="paper",
                            x=0.005, y=-0.002,
                            xanchor="left", yanchor="bottom",
                            font=dict(color="#888", size=10)
                        )
                    ],
                    xaxis=dict(showgrid=False, zeroline=False, showticklabels=False),
                    yaxis=dict(showgrid=False, zeroline=False, showticklabels=False),
                    plot_bgcolor='white',
                    height={height},
                    dragmode='pan'
                ))

# Add legend traces for entity types
legend_colors = {{
    'Person': '#FFB6C1',
    'Organization': '#87CEEB',
    'Concept': '#98FB98',
    'Metric': '#F0E68C',
    'Other': '#D3D3D3'
}}

for entity_type, color in legend_colors.items():
    fig.add_trace(go.Scatter(
        x=[None], y=[None],
        mode='markers',
        marker=dict(size=15, color=color, line=dict(width=1, color='black')),
        name=entity_type,
        showlegend=True
    ))

# Update layout for better interactivity
fig.update_layout(
    legend=dict(
        orientation="v",
        yanchor="top",
        y=0.98,
        xanchor="left",
        x=1.01,
        bgcolor="rgba(255,255,255,0.8)",
        bordercolor="black",
        borderwidth=1
    )
)

# Show the interactive plot
fig.show()

# Also save as HTML for sharing
fig.write_html('knowledge_graph.html')
print(f"\\n✅ Interactive Knowledge Graph created!")
print(f"  📊 Nodes: {{len(G.nodes())}}")
print(f"  🔗 Edges: {{len(G.edges())}}")
print(f"  💾 Saved as: knowledge_graph.html")
print(f"  🌐 Open the HTML file in a browser for full interactivity")
'''
    
    return code


def generate_simple_visualization_code(
    nodes: List[Dict[str, Any]],
    edges: List[Dict[str, Any]],
    title: str = "Knowledge Graph",
) -> str:
    """
    Generate simpler interactive visualization code using Plotly.
    
    Args:
        nodes: List of node dictionaries
        edges: List of edge dictionaries
        title: Title for the visualization
        
    Returns:
        Python code string for a simpler interactive visualization
    """
    nodes_json = json.dumps(nodes, indent=2)
    edges_json = json.dumps(edges, indent=2)
    
    code = f'''import plotly.graph_objects as go
import networkx as nx

# Graph data
nodes_data = {nodes_json}
edges_data = {edges_json}

# Create NetworkX graph
G = nx.DiGraph()

# Add nodes
for node in nodes_data:
    G.add_node(node['id'], name=node.get('name', 'Unknown'))

# Add edges
for edge in edges_data:
    if edge['source'] in G and edge['target'] in G:
        G.add_edge(edge['source'], edge['target'], 
                   label=edge.get('relationship', ''))

# Calculate layout
pos = nx.spring_layout(G, k=1.5, iterations=50, seed=42)

# Edge traces
edge_x, edge_y = [], []
for edge in G.edges():
    x0, y0 = pos[edge[0]]
    x1, y1 = pos[edge[1]]
    edge_x.extend([x0, x1, None])
    edge_y.extend([y0, y1, None])

# Node traces
node_x = [pos[n][0] for n in G.nodes()]
node_y = [pos[n][1] for n in G.nodes()]
node_text = [G.nodes[n].get('name', n[:8]) for n in G.nodes()]

# Create figure
fig = go.Figure(
    data=[
        go.Scatter(x=edge_x, y=edge_y, mode='lines', line=dict(width=2, color='#888'), hoverinfo='none', showlegend=False),
        go.Scatter(x=node_x, y=node_y, mode='markers+text', text=node_text, textposition="middle center",
                   marker=dict(size=20, color='lightblue', line=dict(width=2, color='black')),
                   hovertext=[f"{{G.nodes[n].get('name', 'Unknown')}}" for n in G.nodes()], hoverinfo='text', showlegend=False)
    ],
    layout=go.Layout(
        title='{title} - {{len(G.nodes())}} nodes, {{len(G.edges())}} edges',
        showlegend=False,
        hovermode='closest',
        margin=dict(b=20, l=5, r=5, t=40),
        xaxis=dict(showgrid=False, zeroline=False, showticklabels=False),
        yaxis=dict(showgrid=False, zeroline=False, showticklabels=False),
        height=600
    )
)

fig.show()
fig.write_html('knowledge_graph.html')
print(f"Graph: {{len(G.nodes())}} nodes, {{len(G.edges())}} edges")
'''
    
    return code


async def query_and_visualize_graphiti(
    graphiti_client: Any,
    node_query: str = "*",
    fact_query: str = "*",
    group_id: Optional[str] = None,
    layout: str = "force",
    simple: bool = False,
) -> str:
    """
    Query Graphiti knowledge graph and generate interactive Plotly visualization code.
    
    This function queries Graphiti for ALL nodes and facts (no limits), then generates
    Python code that can be executed in Code Interpreter to create an interactive Plotly visualization.
    
    Args:
        graphiti_client: GraphitiMcpClient instance
        node_query: Search query for nodes (use "*" for all)
        fact_query: Search query for facts/relationships (use "*" for all)
        group_id: Group ID to filter results (optional)
        layout: Graph layout algorithm ('force', 'circular', 'grid', 'random')
        simple: If True, use simpler visualization code
        
    Returns:
        Python code string ready to execute in Code Interpreter
        
    Raises:
        ValueError: If graphiti_client is None or not initialized
    """
    if not graphiti_client:
        raise ValueError("graphiti_client is required")
    
    # Query nodes - use very high limit to get all nodes (or no limit if supported)
    # Most Graphiti implementations support up to 1000+ nodes
    node_args = {
        "query": node_query if node_query != "*" else "",
        "limit": 10000,  # Very high limit to get maximum nodes
        "group_id": group_id or "",
    }
    
    # Query facts - use very high limit to get all relationships
    fact_args = {
        "query": fact_query if fact_query != "*" else "",
        "limit": 10000,  # Very high limit to get maximum facts
        "group_id": group_id or "",
    }
    
    # Execute queries
    nodes_result = await graphiti_client.call_tool("search_nodes", node_args)
    facts_result = await graphiti_client.call_tool("search_memory_facts", fact_args)
    
    # Parse responses
    nodes, edges = query_graphiti_graph_data(nodes_result.to_dict(), facts_result.to_dict())
    
    if not nodes:
        return "# No nodes found in the knowledge graph. Try adding some data first with add_memory."
    
    # Generate visualization code with Plotly
    if simple:
        code = generate_simple_visualization_code(nodes, edges, "Graphiti Knowledge Graph")
    else:
        code = generate_visualization_code(
            nodes, edges,
            title="Graphiti Knowledge Graph (Interactive)",
            layout=layout,
        )
    
    return code


def create_visualization_helper_prompt() -> str:
    """
    Generate a system prompt section that explains how to use visualization helpers.
    
    Returns:
        String with instructions for the AI agent
    """
    return """
    **VISUALIZING THE GRAPHITI KNOWLEDGE GRAPH:**
    
    If the user wants to visualize the Graphiti knowledge graph itself, you can:
    
    1. Query Graphiti to get ALL nodes and relationships (no limits):
       - Use `search_nodes` with a high limit (e.g., limit=10000) to get all entities
       - Use `search_memory_facts` with a high limit (e.g., limit=10000) to get all relationships
       
    2. Then use Code Interpreter to create an interactive Plotly visualization:
       - Use NetworkX to calculate graph layout positions
       - Use Plotly (plotly.graph_objects) to create an interactive graph
       - Save as HTML with fig.write_html() for full interactivity
       - The visualization will be interactive: users can hover, zoom, pan, and drag nodes
    
    Example workflow:
    - Call search_nodes(query="*", limit=10000, group_id="...") to get ALL nodes
    - Call search_memory_facts(query="*", limit=10000, group_id="...") to get ALL relationships
    - In Code Interpreter, create a NetworkX graph from the results for layout calculation
    - Use Plotly to create an interactive visualization with:
      * Color-coded nodes by entity type (Person, Organization, Concept, Metric, Other)
      * Hover tooltips showing full node information
      * Interactive zoom, pan, and drag capabilities
      * Edge labels showing relationships
      * Legend for entity types
    
    The visualization should show:
    - Interactive nodes as colored shapes (different colors for different entity types)
    - Edges as lines showing relationships
    - Hover tooltips with full node details (name, type, summary, etc.)
    - Labels on nodes (entity names)
    - A legend explaining node colors
    - Statistics showing total nodes and edges
    - Save as HTML file for sharing and full interactivity
"""

