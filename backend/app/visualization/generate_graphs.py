"""Generate agent visualization graphs for all stages.

This module creates Graphviz visualizations for each stage's agent architecture,
showing agents, tools, and handoff relationships.

The visualizations follow the OpenAI Agents SDK style:
- Agents are represented as yellow boxes
- Tools are represented as green ellipses  
- Handoffs are directed edges from one agent to another
- Solid arrows for agent-to-agent handoffs
- Dotted arrows for tool invocations

Usage:
    python -m app.visualization.generate_graphs
"""

from __future__ import annotations

from pathlib import Path
from typing import Optional, List, Dict, Any

try:
    import graphviz
    GRAPHVIZ_AVAILABLE = True
except ImportError:
    GRAPHVIZ_AVAILABLE = False


# Node style constants (matching OpenAI Agents SDK style)
AGENT_STYLE = {
    "shape": "box",
    "style": "filled",
    "fillcolor": "#FFFFCC",  # Light yellow
    "color": "#B8860B",      # Dark goldenrod border
    "fontname": "Helvetica",
    "fontsize": "11",
}

TOOL_STYLE = {
    "shape": "ellipse",
    "style": "filled",
    "fillcolor": "#CCFFCC",  # Light green
    "color": "#228B22",      # Forest green border
    "fontname": "Helvetica",
    "fontsize": "10",
}

HUMAN_TOOL_STYLE = {
    "shape": "ellipse",
    "style": "filled",
    "fillcolor": "#FFE4B5",  # Moccasin (orange-ish)
    "color": "#FF8C00",      # Dark orange border
    "fontname": "Helvetica",
    "fontsize": "10",
}

THINKING_STYLE = {
    "shape": "diamond",
    "style": "filled",
    "fillcolor": "#E6E6FA",  # Lavender
    "color": "#9370DB",      # Medium purple border
    "fontname": "Helvetica",
    "fontsize": "9",
}

KG_TOOL_STYLE = {
    "shape": "box",
    "style": "filled,rounded",
    "fillcolor": "#E0F2E0",  # Light green
    "color": "#228B22",      # Forest green border
    "fontname": "Helvetica",
    "fontsize": "8",
}

SUB_TOOL_STYLE = {
    "shape": "box",
    "style": "filled,rounded",
    "fillcolor": "#F0F8F0",  # Very light green
    "color": "#228B22",      # Forest green border
    "fontname": "Helvetica",
    "fontsize": "7",
}

START_END_STYLE = {
    "shape": "circle",
    "style": "filled",
    "fillcolor": "#E0E0E0",  # Light gray
    "color": "#808080",      # Gray border
    "fontname": "Helvetica",
    "fontsize": "9",
    "width": "0.5",
    "fixedsize": "true",
}


def _create_base_graph(name: str) -> "graphviz.Digraph":
    """Create a base Graphviz digraph with common settings."""
    graph = graphviz.Digraph(name=name, format="png")
    graph.attr(
        rankdir="TB",
        bgcolor="white",
        splines="ortho",
        nodesep="0.4",
        ranksep="0.5",
        pad="0.3",
    )
    return graph


def create_stage1_graph() -> "graphviz.Digraph":
    """Create Stage 1 visualization: Reactive Chatbot.
    
    Simple flow: Start -> Chatbot -> Thinking -> End
    """
    graph = _create_base_graph("stage1_agent")
    
    # Nodes
    graph.node("__start__", "start", **START_END_STYLE)
    graph.node("chatbot", "Reactive\nChatbot", **AGENT_STYLE)
    graph.node("thinking", "Thinking\nReasoning", **THINKING_STYLE)
    graph.node("__end__", "end", **START_END_STYLE)
    
    # Main flow
    graph.edge("__start__", "chatbot")
    graph.edge("chatbot", "thinking", style="dashed", color="#9370DB", label="reasoning", fontsize="8")
    graph.edge("thinking", "__end__", style="dashed", color="#9370DB", label="response", fontsize="8")
    
    return graph


def create_stage2_graph() -> "graphviz.Digraph":
    """Create Stage 2 visualization: Single Agent with Tools.
    
    Agent has access to Code Interpreter, Web Search, and Knowledge Graph tools.
    Shows all tools in detail with thinking and looping indicators.
    """
    graph = _create_base_graph("stage2_agent")
    
    # Start/End
    graph.node("__start__", "start", **START_END_STYLE)
    graph.node("__end__", "end", **START_END_STYLE)
    
    # Agent
    graph.node("analyst", "Analyst\nAgent", **AGENT_STYLE)
    
    # Thinking/Reasoning node (between agent and tools)
    graph.node("thinking", "Thinking\nReasoning", **THINKING_STYLE)
    
    # Built-in Tools (main level)
    graph.node("code_interpreter", "Code\nInterpreter", **TOOL_STYLE)
    graph.node("web_search", "Web\nSearch", **TOOL_STYLE)
    
    # Code Interpreter sub-tools
    graph.node("ci_execute", "Execute\nPython", **SUB_TOOL_STYLE)
    graph.node("ci_analyze", "Data\nAnalysis", **SUB_TOOL_STYLE)
    graph.node("ci_viz", "Visualization", **SUB_TOOL_STYLE)
    graph.node("ci_files", "Generate\nFiles", **SUB_TOOL_STYLE)
    graph.node("ci_stats", "Statistics", **SUB_TOOL_STYLE)
    
    # Web Search sub-tools
    graph.node("ws_search", "Search\nWeb", **SUB_TOOL_STYLE)
    graph.node("ws_retrieve", "Retrieve\nResults", **SUB_TOOL_STYLE)
    graph.node("ws_cite", "Cite\nSources", **SUB_TOOL_STYLE)
    
    # Knowledge Graph Tools (detailed)
    graph.node("kg_add", "add_memory", **KG_TOOL_STYLE)
    graph.node("kg_search_nodes", "search_nodes", **KG_TOOL_STYLE)
    graph.node("kg_search_facts", "search_memory_facts", **KG_TOOL_STYLE)
    graph.node("kg_get_episodes", "get_episodes", **KG_TOOL_STYLE)
    graph.node("kg_delete_ep", "delete_episode", **KG_TOOL_STYLE)
    graph.node("kg_get_edge", "get_entity_edge", **KG_TOOL_STYLE)
    graph.node("kg_delete_edge", "delete_entity_edge", **KG_TOOL_STYLE)
    graph.node("kg_clear", "clear_graph", **KG_TOOL_STYLE)
    graph.node("kg_status", "get_status", **KG_TOOL_STYLE)
    
    # Main flow
    graph.edge("__start__", "analyst")
    graph.edge("analyst", "__end__")
    
    # Thinking flow (agent -> thinking -> tools)
    graph.edge("analyst", "thinking", style="dashed", color="#9370DB", label="reasoning", fontsize="8")
    graph.edge("thinking", "code_interpreter", style="dashed", color="#9370DB", label="plan", fontsize="8")
    graph.edge("thinking", "web_search", style="dashed", color="#9370DB", fontsize="8")
    graph.edge("thinking", "kg_add", style="dashed", color="#9370DB", fontsize="8")
    graph.edge("thinking", "kg_search_nodes", style="dashed", color="#9370DB", fontsize="8")
    graph.edge("thinking", "kg_search_facts", style="dashed", color="#9370DB", fontsize="8")
    graph.edge("thinking", "kg_get_episodes", style="dashed", color="#9370DB", fontsize="8")
    graph.edge("thinking", "kg_delete_ep", style="dashed", color="#9370DB", fontsize="8")
    graph.edge("thinking", "kg_get_edge", style="dashed", color="#9370DB", fontsize="8")
    graph.edge("thinking", "kg_delete_edge", style="dashed", color="#9370DB", fontsize="8")
    graph.edge("thinking", "kg_clear", style="dashed", color="#9370DB", fontsize="8")
    graph.edge("thinking", "kg_status", style="dashed", color="#9370DB", fontsize="8")
    
    # Code Interpreter sub-tool connections
    graph.edge("code_interpreter", "ci_execute", style="dotted", arrowhead="none", color="#228B22")
    graph.edge("code_interpreter", "ci_analyze", style="dotted", arrowhead="none", color="#228B22")
    graph.edge("code_interpreter", "ci_viz", style="dotted", arrowhead="none", color="#228B22")
    graph.edge("code_interpreter", "ci_files", style="dotted", arrowhead="none", color="#228B22")
    graph.edge("code_interpreter", "ci_stats", style="dotted", arrowhead="none", color="#228B22")
    
    # Web Search sub-tool connections
    graph.edge("web_search", "ws_search", style="dotted", arrowhead="none", color="#228B22")
    graph.edge("web_search", "ws_retrieve", style="dotted", arrowhead="none", color="#228B22")
    graph.edge("web_search", "ws_cite", style="dotted", arrowhead="none", color="#228B22")
    
    # Looping indicator (self-loop on agent showing iterative tool use)
    graph.edge("analyst", "analyst", style="dashed", color="#FF6B6B", label="loop\n(tool calls)", fontsize="8", constraint="false")
    
    # Use subgraphs to group tools visually
    with graph.subgraph(name="cluster_ci") as ci_cluster:
        ci_cluster.attr(style="dashed", color="#228B22", label="Code Interpreter Operations", fontsize="9")
        ci_cluster.node("ci_execute")
        ci_cluster.node("ci_analyze")
        ci_cluster.node("ci_viz")
        ci_cluster.node("ci_files")
        ci_cluster.node("ci_stats")
    
    with graph.subgraph(name="cluster_ws") as ws_cluster:
        ws_cluster.attr(style="dashed", color="#228B22", label="Web Search Operations", fontsize="9")
        ws_cluster.node("ws_search")
        ws_cluster.node("ws_retrieve")
        ws_cluster.node("ws_cite")
    
    with graph.subgraph(name="cluster_kg") as kg_cluster:
        kg_cluster.attr(style="dashed", color="#228B22", label="Knowledge Graph Tools", fontsize="9")
        kg_cluster.node("kg_add")
        kg_cluster.node("kg_search_nodes")
        kg_cluster.node("kg_search_facts")
        kg_cluster.node("kg_get_episodes")
        kg_cluster.node("kg_delete_ep")
        kg_cluster.node("kg_get_edge")
        kg_cluster.node("kg_delete_edge")
        kg_cluster.node("kg_clear")
        kg_cluster.node("kg_status")
    
    return graph


def create_stage3_graph() -> "graphviz.Digraph":
    """Create Stage 3 visualization: Human-in-the-Loop Single Agent.
    
    Agent with tools plus human guidance checkpoint.
    Shows all tools in detail with thinking and looping indicators.
    """
    graph = _create_base_graph("stage3_agent")
    
    # Start/End
    graph.node("__start__", "start", **START_END_STYLE)
    graph.node("__end__", "end", **START_END_STYLE)
    
    # Agent
    graph.node("hil_analyst", "HIL\nAnalyst", **AGENT_STYLE)
    
    # Thinking/Reasoning node (between agent and human guidance)
    graph.node("thinking", "Thinking\nReasoning", **THINKING_STYLE)
    
    # Human guidance tool (between thinking and tools)
    graph.node("human_guidance", "Human\nGuidance", **HUMAN_TOOL_STYLE)
    
    # Built-in Tools (main level)
    graph.node("code_interpreter", "Code\nInterpreter", **TOOL_STYLE)
    graph.node("web_search", "Web\nSearch", **TOOL_STYLE)
    
    # Code Interpreter sub-tools
    graph.node("ci_execute", "Execute\nPython", **SUB_TOOL_STYLE)
    graph.node("ci_analyze", "Data\nAnalysis", **SUB_TOOL_STYLE)
    graph.node("ci_viz", "Visualization", **SUB_TOOL_STYLE)
    graph.node("ci_files", "Generate\nFiles", **SUB_TOOL_STYLE)
    graph.node("ci_stats", "Statistics", **SUB_TOOL_STYLE)
    
    # Web Search sub-tools
    graph.node("ws_search", "Search\nWeb", **SUB_TOOL_STYLE)
    graph.node("ws_retrieve", "Retrieve\nResults", **SUB_TOOL_STYLE)
    graph.node("ws_cite", "Cite\nSources", **SUB_TOOL_STYLE)
    
    # Knowledge Graph Tools (detailed)
    graph.node("kg_add", "add_memory", **KG_TOOL_STYLE)
    graph.node("kg_search_nodes", "search_nodes", **KG_TOOL_STYLE)
    graph.node("kg_search_facts", "search_memory_facts", **KG_TOOL_STYLE)
    graph.node("kg_get_episodes", "get_episodes", **KG_TOOL_STYLE)
    graph.node("kg_delete_ep", "delete_episode", **KG_TOOL_STYLE)
    graph.node("kg_get_edge", "get_entity_edge", **KG_TOOL_STYLE)
    graph.node("kg_delete_edge", "delete_entity_edge", **KG_TOOL_STYLE)
    graph.node("kg_clear", "clear_graph", **KG_TOOL_STYLE)
    graph.node("kg_status", "get_status", **KG_TOOL_STYLE)
    
    # Main flow
    graph.edge("__start__", "hil_analyst")
    graph.edge("hil_analyst", "__end__")
    
    # Thinking flow (agent -> thinking -> human guidance -> tools)
    graph.edge("hil_analyst", "thinking", style="dashed", color="#9370DB", label="reasoning", fontsize="8")
    graph.edge("thinking", "human_guidance", style="dashed", color="#FF8C00", label="proposal", fontsize="8")
    graph.edge("human_guidance", "code_interpreter", style="dashed", color="#FF8C00", label="approved", fontsize="8")
    graph.edge("human_guidance", "web_search", style="dashed", color="#FF8C00", fontsize="8")
    graph.edge("human_guidance", "kg_add", style="dashed", color="#FF8C00", fontsize="8")
    graph.edge("human_guidance", "kg_search_nodes", style="dashed", color="#FF8C00", fontsize="8")
    graph.edge("human_guidance", "kg_search_facts", style="dashed", color="#FF8C00", fontsize="8")
    graph.edge("human_guidance", "kg_get_episodes", style="dashed", color="#FF8C00", fontsize="8")
    graph.edge("human_guidance", "kg_delete_ep", style="dashed", color="#FF8C00", fontsize="8")
    graph.edge("human_guidance", "kg_get_edge", style="dashed", color="#FF8C00", fontsize="8")
    graph.edge("human_guidance", "kg_delete_edge", style="dashed", color="#FF8C00", fontsize="8")
    graph.edge("human_guidance", "kg_clear", style="dashed", color="#FF8C00", fontsize="8")
    graph.edge("human_guidance", "kg_status", style="dashed", color="#FF8C00", fontsize="8")
    
    # Code Interpreter sub-tool connections
    graph.edge("code_interpreter", "ci_execute", style="dotted", arrowhead="none", color="#228B22")
    graph.edge("code_interpreter", "ci_analyze", style="dotted", arrowhead="none", color="#228B22")
    graph.edge("code_interpreter", "ci_viz", style="dotted", arrowhead="none", color="#228B22")
    graph.edge("code_interpreter", "ci_files", style="dotted", arrowhead="none", color="#228B22")
    graph.edge("code_interpreter", "ci_stats", style="dotted", arrowhead="none", color="#228B22")
    
    # Web Search sub-tool connections
    graph.edge("web_search", "ws_search", style="dotted", arrowhead="none", color="#228B22")
    graph.edge("web_search", "ws_retrieve", style="dotted", arrowhead="none", color="#228B22")
    graph.edge("web_search", "ws_cite", style="dotted", arrowhead="none", color="#228B22")
    
    # Looping indicator (self-loop on agent showing iterative tool use and human guidance loop)
    graph.edge("hil_analyst", "hil_analyst", style="dashed", color="#FF6B6B", label="loop\n(tool calls\n& approvals)", fontsize="8", constraint="false")
    
    # Use subgraphs to group tools visually
    with graph.subgraph(name="cluster_ci") as ci_cluster:
        ci_cluster.attr(style="dashed", color="#228B22", label="Code Interpreter Operations", fontsize="9")
        ci_cluster.node("ci_execute")
        ci_cluster.node("ci_analyze")
        ci_cluster.node("ci_viz")
        ci_cluster.node("ci_files")
        ci_cluster.node("ci_stats")
    
    with graph.subgraph(name="cluster_ws") as ws_cluster:
        ws_cluster.attr(style="dashed", color="#228B22", label="Web Search Operations", fontsize="9")
        ws_cluster.node("ws_search")
        ws_cluster.node("ws_retrieve")
        ws_cluster.node("ws_cite")
    
    with graph.subgraph(name="cluster_kg") as kg_cluster:
        kg_cluster.attr(style="dashed", color="#228B22", label="Knowledge Graph Tools", fontsize="9")
        kg_cluster.node("kg_add")
        kg_cluster.node("kg_search_nodes")
        kg_cluster.node("kg_search_facts")
        kg_cluster.node("kg_get_episodes")
        kg_cluster.node("kg_delete_ep")
        kg_cluster.node("kg_get_edge")
        kg_cluster.node("kg_delete_edge")
        kg_cluster.node("kg_clear")
        kg_cluster.node("kg_status")
    
    return graph


def create_stage4_graph() -> "graphviz.Digraph":
    """Create Stage 4 visualization: Autonomous Multi-Agent System.
    
    Manager orchestrates specialized agents via agents-as-tools pattern.
    Manager calls specialist agents as tools (not handoffs).
    Parallel tool calls enable concurrent agent execution.
    """
    graph = _create_base_graph("stage4_agent")
    
    # Start/End
    graph.node("__start__", "start", **START_END_STYLE)
    graph.node("__end__", "end", **START_END_STYLE)
    
    # Manager Agent (Central Orchestrator)
    graph.node("manager", "Manager\nOrchestrator", **AGENT_STYLE)
    graph.node("mgr_thinking", "Task\nDecomposition", **THINKING_STYLE)
    graph.node("mgr_synthesize", "Synthesize\nResults", **THINKING_STYLE)
    
    # Group Chat (for updates)
    graph.node("group_chat", "Group\nChat", **HUMAN_TOOL_STYLE)
    
    # Agent Tools (Specialists exposed as tools)
    graph.node("researcher_tool", "Researcher\nTool", **TOOL_STYLE)
    graph.node("analyst_tool", "Data Analyst\nTool", **TOOL_STYLE)
    graph.node("visualizer_tool", "Visualizer\nTool", **TOOL_STYLE)
    graph.node("writer_tool", "Writer\nTool", **TOOL_STYLE)
    
    # Specialist Agent internal tools
    graph.node("researcher", "Researcher\nAgent", **AGENT_STYLE)
    graph.node("analyst", "Data Analyst\nAgent", **AGENT_STYLE)
    graph.node("visualizer", "Visualizer\nAgent", **AGENT_STYLE)
    graph.node("writer", "Writer\nAgent", **AGENT_STYLE)
    
    # Specialist tools
    graph.node("web_search", "Web\nSearch", **SUB_TOOL_STYLE)
    graph.node("code_interp1", "Code\nInterpreter", **SUB_TOOL_STYLE)
    graph.node("code_interp2", "Code\nInterpreter", **SUB_TOOL_STYLE)
    graph.node("img_gen", "Image\nGeneration", **SUB_TOOL_STYLE)
    
    # Main flow - Manager is central
    graph.edge("__start__", "manager")
    graph.edge("manager", "__end__")
    
    # Manager thinking flow
    graph.edge("manager", "mgr_thinking", style="dashed", color="#9370DB", label="reasoning", fontsize="8")
    
    # Manager calls agent tools (agents-as-tools pattern)
    graph.edge("mgr_thinking", "researcher_tool", style="solid", color="#3B82F6", label="tool call", fontsize="8")
    graph.edge("mgr_thinking", "analyst_tool", style="solid", color="#3B82F6", label="tool call", fontsize="8")
    graph.edge("mgr_thinking", "visualizer_tool", style="solid", color="#3B82F6", label="tool call", fontsize="8")
    graph.edge("mgr_thinking", "writer_tool", style="solid", color="#3B82F6", label="tool call", fontsize="8")
    
    # Agent tools execute underlying agents
    graph.edge("researcher_tool", "researcher", style="dashed", color="#9370DB", fontsize="8")
    graph.edge("analyst_tool", "analyst", style="dashed", color="#9370DB", fontsize="8")
    graph.edge("visualizer_tool", "visualizer", style="dashed", color="#9370DB", fontsize="8")
    graph.edge("writer_tool", "writer", style="dashed", color="#9370DB", fontsize="8")
    
    # Specialist agents use their tools
    graph.edge("researcher", "web_search", style="dotted", color="#228B22", fontsize="8")
    graph.edge("analyst", "code_interp1", style="dotted", color="#228B22", fontsize="8")
    graph.edge("visualizer", "code_interp2", style="dotted", color="#228B22", fontsize="8")
    graph.edge("visualizer", "img_gen", style="dotted", color="#228B22", fontsize="8")
    
    # Results flow back to manager for synthesis
    graph.edge("researcher_tool", "mgr_synthesize", style="dashed", color="#808080", label="result", fontsize="8")
    graph.edge("analyst_tool", "mgr_synthesize", style="dashed", color="#808080", label="result", fontsize="8")
    graph.edge("visualizer_tool", "mgr_synthesize", style="dashed", color="#808080", label="result", fontsize="8")
    graph.edge("writer_tool", "mgr_synthesize", style="dashed", color="#808080", label="result", fontsize="8")
    
    # Manager synthesizes and responds
    graph.edge("mgr_synthesize", "manager", style="dashed", color="#9370DB", fontsize="8")
    
    # Group chat updates
    graph.edge("manager", "group_chat", style="dotted", color="#FF8C00", label="stream", fontsize="8")
    
    # Parallel execution indicator (concurrent tool calls)
    graph.edge("researcher_tool", "analyst_tool", style="dashed", color="#FF6B6B", label="parallel", fontsize="8", constraint="false")
    graph.edge("analyst_tool", "visualizer_tool", style="dashed", color="#FF6B6B", label="parallel", fontsize="8", constraint="false")
    
    # Use subgraphs to group agent tools
    with graph.subgraph(name="cluster_agent_tools") as tools_cluster:
        tools_cluster.attr(style="dashed", color="#3B82F6", label="Manager's Agent Tools", fontsize="9")
        tools_cluster.node("researcher_tool")
        tools_cluster.node("analyst_tool")
        tools_cluster.node("visualizer_tool")
        tools_cluster.node("writer_tool")
    
    with graph.subgraph(name="cluster_specialists") as spec_cluster:
        spec_cluster.attr(style="dashed", color="#10B981", label="Specialist Agents", fontsize="9")
        spec_cluster.node("researcher")
        spec_cluster.node("analyst")
        spec_cluster.node("visualizer")
        spec_cluster.node("writer")
    
    return graph


def create_stage5_graph() -> "graphviz.Digraph":
    """Create Stage 5 visualization: Human-in-the-Loop Multi-Agent System.
    
    Identical to Stage 4 but with human guidance checkpoints.
    Manager orchestrates specialized agents with HIL approval.
    """
    graph = _create_base_graph("stage5_agent")
    
    # Start/End
    graph.node("__start__", "start", **START_END_STYLE)
    graph.node("__end__", "end", **START_END_STYLE)
    
    # Manager Agent
    graph.node("manager", "Manager\nAgent", **AGENT_STYLE)
    graph.node("mgr_thinking", "Thinking\nOrchestration", **THINKING_STYLE)
    graph.node("mgr_hil", "Human\nGuidance", **HUMAN_TOOL_STYLE)
    
    # Group Chat (for updates)
    graph.node("group_chat", "Group\nChat", **HUMAN_TOOL_STYLE)
    
    # Specialist Agents
    graph.node("data_scientist", "Data\nScientist", **AGENT_STYLE)
    graph.node("ds_thinking", "Thinking\nQuant Analysis", **THINKING_STYLE)
    graph.node("ds_hil", "Human\nGuidance", **HUMAN_TOOL_STYLE)
    
    graph.node("analyst", "Analyst\nAgent", **AGENT_STYLE)
    graph.node("an_thinking", "Thinking\nQual Analysis", **THINKING_STYLE)
    graph.node("an_hil", "Human\nGuidance", **HUMAN_TOOL_STYLE)
    
    graph.node("business_intel", "Business\nIntel", **AGENT_STYLE)
    graph.node("bi_thinking", "Thinking\nSynthesis", **THINKING_STYLE)
    graph.node("bi_hil", "Human\nGuidance", **HUMAN_TOOL_STYLE)
    
    # Data Scientist Tools
    graph.node("ds_code", "Code\nInterpreter", **TOOL_STYLE)
    graph.node("ds_web", "Web\nSearch", **TOOL_STYLE)
    graph.node("ds_kg", "Knowledge\nGraph", **TOOL_STYLE)
    graph.node("ds_stats", "Statistics", **SUB_TOOL_STYLE)
    graph.node("ds_quant", "Quantitative\nAnalysis", **SUB_TOOL_STYLE)
    
    # Analyst Tools
    graph.node("an_code", "Code\nInterpreter", **TOOL_STYLE)
    graph.node("an_web", "Web\nSearch", **TOOL_STYLE)
    graph.node("an_kg", "Knowledge\nGraph", **TOOL_STYLE)
    graph.node("an_themes", "Extract\nThemes", **SUB_TOOL_STYLE)
    graph.node("an_qual", "Qualitative\nAnalysis", **SUB_TOOL_STYLE)
    
    # Business Intel Tools
    graph.node("bi_code", "Code\nInterpreter", **TOOL_STYLE)
    graph.node("bi_web", "Web\nSearch", **TOOL_STYLE)
    graph.node("bi_kg", "Knowledge\nGraph", **TOOL_STYLE)
    graph.node("bi_insights", "Generate\nInsights", **SUB_TOOL_STYLE)
    graph.node("bi_synthesize", "Synthesize\nReport", **SUB_TOOL_STYLE)
    
    # Main flow
    graph.edge("__start__", "manager")
    graph.edge("manager", "__end__")
    
    # Manager thinking and HIL flow
    graph.edge("manager", "mgr_thinking", style="dashed", color="#9370DB", label="reasoning", fontsize="8")
    graph.edge("mgr_thinking", "mgr_hil", style="dashed", color="#FF8C00", label="proposal", fontsize="8")
    graph.edge("mgr_hil", "data_scientist", style="dashed", color="#FF8C00", label="approved", fontsize="8")
    graph.edge("mgr_hil", "analyst", style="dashed", color="#FF8C00", label="approved", fontsize="8")
    graph.edge("mgr_hil", "business_intel", style="dashed", color="#FF8C00", label="approved", fontsize="8")
    
    # Specialist thinking and HIL flows
    graph.edge("data_scientist", "ds_thinking", style="dashed", color="#9370DB", fontsize="8")
    graph.edge("ds_thinking", "ds_hil", style="dashed", color="#FF8C00", label="proposal", fontsize="8")
    graph.edge("ds_hil", "ds_code", style="dashed", color="#FF8C00", label="approved", fontsize="8")
    graph.edge("ds_hil", "ds_web", style="dashed", color="#FF8C00", fontsize="8")
    graph.edge("ds_hil", "ds_kg", style="dashed", color="#FF8C00", fontsize="8")
    
    graph.edge("analyst", "an_thinking", style="dashed", color="#9370DB", fontsize="8")
    graph.edge("an_thinking", "an_hil", style="dashed", color="#FF8C00", label="proposal", fontsize="8")
    graph.edge("an_hil", "an_code", style="dashed", color="#FF8C00", label="approved", fontsize="8")
    graph.edge("an_hil", "an_web", style="dashed", color="#FF8C00", fontsize="8")
    graph.edge("an_hil", "an_kg", style="dashed", color="#FF8C00", fontsize="8")
    
    graph.edge("business_intel", "bi_thinking", style="dashed", color="#9370DB", fontsize="8")
    graph.edge("bi_thinking", "bi_hil", style="dashed", color="#FF8C00", label="proposal", fontsize="8")
    graph.edge("bi_hil", "bi_code", style="dashed", color="#FF8C00", label="approved", fontsize="8")
    graph.edge("bi_hil", "bi_web", style="dashed", color="#FF8C00", fontsize="8")
    graph.edge("bi_hil", "bi_kg", style="dashed", color="#FF8C00", fontsize="8")
    
    # Tool connections for Data Scientist
    graph.edge("ds_code", "ds_stats", style="dotted", arrowhead="none", color="#228B22")
    graph.edge("ds_code", "ds_quant", style="dotted", arrowhead="none", color="#228B22")
    
    # Tool connections for Analyst
    graph.edge("an_code", "an_themes", style="dotted", arrowhead="none", color="#228B22")
    graph.edge("an_code", "an_qual", style="dotted", arrowhead="none", color="#228B22")
    
    # Tool connections for Business Intel
    graph.edge("bi_code", "bi_insights", style="dotted", arrowhead="none", color="#228B22")
    graph.edge("bi_code", "bi_synthesize", style="dotted", arrowhead="none", color="#228B22")
    
    # Group chat updates (all agents update group chat)
    graph.edge("data_scientist", "group_chat", style="dotted", color="#FF8C00", label="update", fontsize="8")
    graph.edge("analyst", "group_chat", style="dotted", color="#FF8C00", label="update", fontsize="8")
    graph.edge("business_intel", "group_chat", style="dotted", color="#FF8C00", label="update", fontsize="8")
    graph.edge("manager", "group_chat", style="dotted", color="#FF8C00", label="coordinate", fontsize="8")
    
    # Handoffs between agents (Business Intel uses outputs from others)
    graph.edge("data_scientist", "business_intel", style="dashed", color="#808080", label="results", fontsize="8")
    graph.edge("analyst", "business_intel", style="dashed", color="#808080", label="results", fontsize="8")
    
    # Agents back to manager (for coordination)
    graph.edge("data_scientist", "manager", style="dashed", color="#808080", label="complete", fontsize="8")
    graph.edge("analyst", "manager", style="dashed", color="#808080", label="complete", fontsize="8")
    graph.edge("business_intel", "manager", style="dashed", color="#808080", label="complete", fontsize="8")
    
    # Simultaneous execution indicator (parallel execution with HIL)
    graph.edge("data_scientist", "data_scientist", style="dashed", color="#FF6B6B", label="parallel\n+ HIL", fontsize="8", constraint="false")
    graph.edge("analyst", "analyst", style="dashed", color="#FF6B6B", label="parallel\n+ HIL", fontsize="8", constraint="false")
    
    # Use subgraphs to group tools by agent
    with graph.subgraph(name="cluster_ds") as ds_cluster:
        ds_cluster.attr(style="dashed", color="#3B82F6", label="Data Scientist Tools", fontsize="9")
        ds_cluster.node("ds_code")
        ds_cluster.node("ds_web")
        ds_cluster.node("ds_kg")
        ds_cluster.node("ds_stats")
        ds_cluster.node("ds_quant")
    
    with graph.subgraph(name="cluster_an") as an_cluster:
        an_cluster.attr(style="dashed", color="#10B981", label="Analyst Tools", fontsize="9")
        an_cluster.node("an_code")
        an_cluster.node("an_web")
        an_cluster.node("an_kg")
        an_cluster.node("an_themes")
        an_cluster.node("an_qual")
    
    with graph.subgraph(name="cluster_bi") as bi_cluster:
        bi_cluster.attr(style="dashed", color="#F59E0B", label="Business Intel Tools", fontsize="9")
        bi_cluster.node("bi_code")
        bi_cluster.node("bi_web")
        bi_cluster.node("bi_kg")
        bi_cluster.node("bi_insights")
        bi_cluster.node("bi_synthesize")
    
    return graph


def generate_stage_graph(stage: int, output_dir: Path) -> Optional[Path]:
    """Generate a graph for a specific stage.
    
    Args:
        stage: Stage number (1-4)
        output_dir: Directory to save the graph
        
    Returns:
        Path to the generated PNG file, or None if failed
    """
    if not GRAPHVIZ_AVAILABLE:
        print(f"Warning: graphviz not available. Cannot generate graph for stage {stage}.")
        return None
    
    graph_creators = {
        1: create_stage1_graph,
        2: create_stage2_graph,
        3: create_stage3_graph,
        4: create_stage4_graph,
        5: create_stage5_graph,
    }
    
    creator = graph_creators.get(stage)
    if not creator:
        print(f"Unknown stage: {stage}")
        return None
    
    graph = creator()
    
    output_dir.mkdir(parents=True, exist_ok=True)
    filename = str(output_dir / f"stage{stage}_graph")
    
    try:
        # Render the graph to PNG
        graph.render(filename, cleanup=True)
        output_path = Path(f"{filename}.png")
        if output_path.exists():
            print(f"Generated: {output_path}")
            return output_path
        else:
            print(f"Warning: Expected file not found: {output_path}")
            return None
    except Exception as e:
        print(f"Error generating graph for stage {stage}: {e}")
        return None


def generate_all_stage_graphs(output_dir: Optional[Path] = None) -> Dict[int, Optional[Path]]:
    """Generate visualization graphs for all stages.
    
    Args:
        output_dir: Directory to save graphs. Defaults to frontend/public/agent-graphs
        
    Returns:
        Dictionary mapping stage numbers to generated file paths
    """
    if output_dir is None:
        # Default to frontend/public/agent-graphs
        backend_dir = Path(__file__).parent.parent.parent
        output_dir = backend_dir.parent / "frontend" / "public" / "agent-graphs"
    
    results = {}
    for stage in [1, 2, 3, 4, 5]:
        results[stage] = generate_stage_graph(stage, output_dir)
    
    return results


if __name__ == "__main__":
    import sys
    
    if not GRAPHVIZ_AVAILABLE:
        print("Error: graphviz Python package not available.")
        print("Install with: pip install graphviz")
        sys.exit(1)
    
    print("Generating agent visualization graphs...")
    results = generate_all_stage_graphs()
    
    print("\nResults:")
    for stage, path in results.items():
        status = f"✓ {path}" if path else "✗ Failed"
        print(f"  Stage {stage}: {status}")

