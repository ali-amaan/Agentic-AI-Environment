# Graphiti Knowledge Graph Visualizer

Helper functions to query and visualize Graphiti knowledge graphs with interactive Plotly visualizations.

## Overview

This module provides utilities to:
1. Query Graphiti knowledge graph via MCP client (with no limits - retrieves maximum nodes and facts)
2. Convert Graphiti data to interactive Plotly graph format
3. Generate Python code for interactive visualization

## Key Functions

### `query_and_visualize_graphiti()`

Main function that queries Graphiti and generates visualization code.

```python
from app.visualization.graphiti_visualizer import query_and_visualize_graphiti
from app.integrations.graphiti_mcp_client import GraphitiMcpClient

# Initialize client
client = GraphitiMcpClient(base_url="http://localhost:4000/mcp/")
await client.connect()

# Query and generate visualization code (no limits - gets maximum nodes and facts)
code = await query_and_visualize_graphiti(
    graphiti_client=client,
    node_query="*",  # Get all nodes, or use specific query like "revenue metrics"
    fact_query="*",  # Get all relationships, or use specific query
    group_id="session_123",
    layout="force",  # Options: 'force', 'circular', 'grid', 'random'
    simple=False,  # Use simpler visualization if True
)

# The code can then be executed in Code Interpreter
print(code)
```

### `query_graphiti_graph_data()`

Extract and format graph data from Graphiti MCP responses.

```python
from app.visualization.graphiti_visualizer import query_graphiti_graph_data

# After calling Graphiti MCP tools
nodes_result = await client.call_tool("search_nodes", {...})
facts_result = await client.call_tool("search_memory_facts", {...})

# Extract data
nodes, edges = query_graphiti_graph_data(
    nodes_result.to_dict(),
    facts_result.to_dict()
)
```

### `generate_visualization_code()`

Generate Python code to visualize graph data.

```python
from app.visualization.graphiti_visualizer import generate_visualization_code

code = generate_visualization_code(
    nodes=nodes_list,
    edges=edges_list,
    title="My Knowledge Graph",
    layout="spring",
    node_size=1000,
    font_size=10,
    figsize=(16, 12),
)
```

## Usage in Stage 2

The visualization helper is automatically available in Stage 2 when Graphiti is enabled. The AI agent can:

1. **Query Graphiti** using `search_nodes` and `search_memory_facts` tools
2. **Visualize the results** using Code Interpreter with NetworkX and matplotlib

### Example Workflow

When a user asks to "visualize the knowledge graph", the agent will:

1. Call `search_nodes(query="*", limit=10000, group_id="...")` to get ALL entities (no limit)
2. Call `search_memory_facts(query="*", limit=10000, group_id="...")` to get ALL relationships (no limit)
3. Use Code Interpreter to:
   - Create a NetworkX graph from the results for layout calculation
   - Use Plotly to create an interactive visualization
   - Color nodes by entity type
   - Add hover tooltips, zoom, pan, and drag capabilities
   - Save as HTML file for full interactivity

## Visualization Features

The generated interactive Plotly visualization includes:

- **Interactive nodes** with hover tooltips showing:
  - Entity name
  - Entity type
  - Labels
  - Summary/description
  - Node ID

- **Node colors** by entity type:
  - Light pink (#FFB6C1): Person
  - Sky blue (#87CEEB): Organization
  - Pale green (#98FB98): Concept
  - Khaki (#F0E68C): Metric
  - Light gray (#D3D3D3): Other

- **Interactive features**:
  - Hover over nodes to see full details
  - Zoom in/out with mouse wheel
  - Pan by dragging the background
  - Drag nodes to rearrange (if enabled)
  - Click and explore connections

- **Edge visualization** showing relationships between nodes
- **Node labels** showing entity names
- **Statistics** in title showing total node and edge counts
- **Legend** explaining node colors
- **Multiple layouts**: force (spring), circular, grid, random

## Example Output

The visualization code generates:
- **Interactive HTML file** (`knowledge_graph.html`) that can be:
  - Opened in any web browser
  - Shared with others
  - Embedded in web pages
  - Fully interactive with hover, zoom, pan features

- **Live Plotly figure** displayed in Code Interpreter with full interactivity

## Integration

The helper functions are designed to work seamlessly with:
- **Graphiti MCP Client**: For querying the knowledge graph
- **Code Interpreter**: For executing the visualization code
- **Stage 2 Agent**: Automatically available when Graphiti is enabled

## Notes

- Visualization is **independent** of Graphiti - it can visualize any graph data
- Graphiti provides the **data**, visualization provides the **interactive display**
- The functions generate **Python code** that must be executed (typically in Code Interpreter)
- **No limits**: Queries use limit=10000 to retrieve maximum nodes and facts
- The visualization is **interactive** - users can explore the graph dynamically
- **Plotly-based**: Uses Plotly for modern, interactive web-based visualizations
- **HTML export**: Saves as HTML for sharing and embedding in web applications

