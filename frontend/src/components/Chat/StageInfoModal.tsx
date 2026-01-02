/**
 * Stage Info Modal - Rich animated popup explaining stage features
 */

import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  IconX,
  IconMessageChatbot,
  IconCode,
  IconWorld,
  IconUsers,
  IconBrain,
  IconShieldCheck,
  IconRocket,
  IconArrowRight,
  IconSparkles,
  IconTool,
  IconEye,
  IconRefresh,
  IconHierarchy2,
} from "@tabler/icons-react";

type StageData = {
  stage: 1 | 2 | 3 | 4 | 5;
  name: string;
  tagline: string;
  description: string;
  color: string;
  gradient: string;
  icon: React.ReactNode;
  features: {
    icon: React.ReactNode;
    title: string;
    description: string;
  }[];
  capabilities: string[];
  limitations?: string[];
  bestFor: string;
};

const stageDataMap: Record<number, StageData> = {
  1: {
    stage: 1,
    name: "Reactive Chatbot",
    tagline: "Simple & Fast Responses",
    description: "A stateless LLM baseline that provides direct responses without memory or tool access. Perfect for quick questions and simple analysis tasks.",
    color: "#3B82F6",
    gradient: "from-blue-500 to-blue-600",
    icon: <IconMessageChatbot className="w-8 h-8" />,
    features: [
      {
        icon: <IconRocket className="w-5 h-5" />,
        title: "Instant Responses",
        description: "No waiting for tool execution or agent coordination",
      },
      {
        icon: <IconMessageChatbot className="w-5 h-5" />,
        title: "Direct LLM Access",
        description: "Raw GPT-4 responses without intermediaries",
      },
      {
        icon: <IconSparkles className="w-5 h-5" />,
        title: "Minimal Overhead",
        description: "Lightweight processing for simple tasks",
      },
    ],
    capabilities: [
      "Answer questions about your data",
      "Provide general analysis suggestions",
      "Explain concepts and methodologies",
      "Generate simple summaries",
    ],
    limitations: [
      "No code execution capability",
      "Cannot search the web",
      "No memory between messages",
      "Limited to text responses",
    ],
    bestFor: "Quick questions, brainstorming, and understanding your data at a high level",
  },
  2: {
    stage: 2,
    name: "Single Agent",
    tagline: "Autonomous Tool-Equipped Agent",
    description: "A powerful autonomous agent with access to code execution, web search, and optional knowledge graph tools. Can perform real analysis on your data, fetch external information, and build persistent knowledge representations.",
    color: "#F59E0B",
    gradient: "from-amber-500 to-orange-500",
    icon: <IconTool className="w-8 h-8" />,
    features: [
      {
        icon: <IconCode className="w-5 h-5" />,
        title: "Code Interpreter",
        description: "Execute Python code for data analysis and visualization",
      },
      {
        icon: <IconWorld className="w-5 h-5" />,
        title: "Web Search",
        description: "Search the internet for relevant information",
      },
      {
        icon: <IconHierarchy2 className="w-5 h-5" />,
        title: "Knowledge Graph",
        description: "Optional persistent knowledge graph for memory and analysis",
      },
      {
        icon: <IconBrain className="w-5 h-5" />,
        title: "Autonomous Reasoning",
        description: "Plans and executes multi-step analysis tasks",
      },
    ],
    capabilities: [
      "Run Python code on your dataset",
      "Generate charts and visualizations",
      "Search for domain knowledge",
      "Build queryable knowledge graphs (optional)",
      "Perform statistical analysis",
      "Create data transformations",
    ],
    bestFor: "Hands-off data analysis where you want the AI to autonomously explore and analyze",
  },
  3: {
    stage: 3,
    name: "Human-Guided Agent",
    tagline: "Tools + Approval Checkpoints",
    description: "A single tool-equipped agent (Code Interpreter, Web Search, optional Knowledge Graph) that pauses for human approval at key decision points. Great for controlled, auditable analysis.",
    color: "#F97316",
    gradient: "from-orange-500 to-red-500",
    icon: <IconShieldCheck className="w-8 h-8" />,
    features: [
      {
        icon: <IconCode className="w-5 h-5" />,
        title: "Code Interpreter",
        description: "Execute Python code for data analysis and visualization",
      },
      {
        icon: <IconWorld className="w-5 h-5" />,
        title: "Web Search",
        description: "Search the internet for relevant information",
      },
      {
        icon: <IconHierarchy2 className="w-5 h-5" />,
        title: "Knowledge Graph",
        description: "Optional persistent knowledge graph for memory and retrieval",
      },
      {
        icon: <IconShieldCheck className="w-5 h-5" />,
        title: "Approval Checkpoints",
        description: "Review and approve agent proposals before execution",
      },
      {
        icon: <IconEye className="w-5 h-5" />,
        title: "Full Transparency",
        description: "See agent reasoning and decision-making process",
      },
    ],
    capabilities: [
      "Run Python code on your dataset",
      "Generate charts and visualizations",
      "Search for domain knowledge",
      "Store and query a knowledge graph (optional)",
      "Human approval for key actions",
      "Transparent reasoning trails",
    ],
    bestFor: "Careful analysis where you want tool power plus explicit human approval at key decisions",
  },
  4: {
    stage: 4,
    name: "Autonomous Multi-Agent",
    tagline: "Self-Orchestrating AI Team",
    description: "A fully autonomous multi-agent system that self-organizes, delegates tasks, and includes built-in self-critique mechanisms. Maximum autonomy with quality assurance.",
    color: "#EF4444",
    gradient: "from-red-500 to-rose-600",
    icon: <IconBrain className="w-8 h-8" />,
    features: [
      {
        icon: <IconRefresh className="w-5 h-5" />,
        title: "Self-Critique",
        description: "Agents review and improve each other's work",
      },
      {
        icon: <IconBrain className="w-5 h-5" />,
        title: "Auto-Orchestration",
        description: "Dynamic task planning and delegation",
      },
      {
        icon: <IconRocket className="w-5 h-5" />,
        title: "Full Autonomy",
        description: "End-to-end analysis without intervention",
      },
    ],
    capabilities: [
      "Fully autonomous operation",
      "Self-improving analysis",
      "Quality assurance loops",
      "Complex multi-step workflows",
      "Comprehensive reports",
    ],
    bestFor: "Large-scale analysis where you want comprehensive results with minimal intervention",
  },
  5: {
    stage: 5,
    name: "HIL Multi-Agent System",
    tagline: "Human-Guided Multi-Agent Collaboration",
    description: "A powerful multi-agent system combining Stage 4's autonomous capabilities with human guidance checkpoints. The Manager presents an execution plan for approval before starting, and seeks human input at key decision points. Specialists can surface clarifications through the Manager.",
    color: "#8B5CF6",
    gradient: "from-purple-500 to-violet-600",
    icon: <IconUsers className="w-8 h-8" />,
    features: [
      {
        icon: <IconShieldCheck className="w-5 h-5" />,
        title: "Plan Approval",
        description: "Manager proposes execution plan options for human approval before starting",
      },
      {
        icon: <IconUsers className="w-5 h-5" />,
        title: "Multi-Agent Team",
        description: "Specialized agents (Analyst, Researcher, etc.) work in parallel under Manager coordination",
      },
      {
        icon: <IconBrain className="w-5 h-5" />,
        title: "Manager-Mediated Decisions",
        description: "Manager translates specialist clarification needs into human-friendly questions",
      },
      {
        icon: <IconEye className="w-5 h-5" />,
        title: "Full Transparency",
        description: "See all agent reasoning, tool calls, and approval checkpoints",
      },
    ],
    capabilities: [
      "Mandatory execution plan approval",
      "Multi-agent parallel delegation",
      "Manager-mediated clarifications",
      "Human approval at key decision points",
      "Code execution & visualization",
      "Web search & research",
      "Image generation",
    ],
    bestFor: "Complex analysis where you want multi-agent power with human oversight and control over the execution plan",
  },
};

// Agent graph paths for each stage
const agentGraphPaths: Record<number, { primary: string; fallback: string }> = {
  1: { primary: "/agent-graphs/stage1_graph.svg", fallback: "/agent-graphs/stage1_graph.png" },
  2: { primary: "/agent-graphs/stage2_graph.svg", fallback: "/agent-graphs/stage2_graph.png" },
  3: { primary: "/agent-graphs/stage3_graph.svg", fallback: "/agent-graphs/stage3_graph.png" },
  4: { primary: "/agent-graphs/stage4_graph.svg", fallback: "/agent-graphs/stage4_graph.png" },
  5: { primary: "/agent-graphs/stage5_graph.svg", fallback: "/agent-graphs/stage5_graph.png" },
};

type Props = {
  stage: 1 | 2 | 3 | 4 | 5;
  isOpen: boolean;
  onClose: () => void;
};

export const StageInfoModal = ({ stage, isOpen, onClose }: Props) => {
  const data = stageDataMap[stage];
  const [showGraph, setShowGraph] = useState(false);
  const graphPath = agentGraphPaths[stage]?.primary;
  const graphFallbackPath = agentGraphPaths[stage]?.fallback;
  const [graphSrc, setGraphSrc] = useState(graphPath);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[250] flex items-center justify-center p-4"
          onClick={onClose}
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          />

          {/* Modal */}
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ type: "spring", stiffness: 300, damping: 25 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-[85vw] max-w-4xl h-[85vh] overflow-hidden rounded-2xl border border-white/10 bg-slate-900/95 shadow-2xl flex flex-col"
          >
            {/* Header with gradient */}
            <div
              className={`relative px-6 pt-6 pb-8 bg-gradient-to-br ${data.gradient} overflow-hidden`}
            >
              {/* Decorative elements */}
              <div className="absolute inset-0 opacity-20">
                <div className="absolute top-0 right-0 w-64 h-64 rounded-full bg-white/20 blur-3xl -translate-y-1/2 translate-x-1/2" />
                <div className="absolute bottom-0 left-0 w-48 h-48 rounded-full bg-black/20 blur-2xl translate-y-1/2 -translate-x-1/2" />
              </div>

              {/* Close button */}
              <button
                onClick={onClose}
                className="absolute top-4 right-4 p-2 rounded-full bg-black/20 hover:bg-black/30 transition-colors z-10"
              >
                <IconX className="w-5 h-5 text-white" />
              </button>

              {/* Header content */}
              <div className="relative flex items-start gap-4">
                <motion.div
                  initial={{ scale: 0, rotate: -180 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: "spring", stiffness: 200, damping: 15, delay: 0.1 }}
                  className="flex-shrink-0 p-3 rounded-xl bg-white/20 backdrop-blur-sm"
                >
                  {data.icon}
                </motion.div>
                <div>
                  <motion.div
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.15 }}
                    className="flex items-center gap-2 mb-1"
                  >
                    <span className="text-white/60 text-sm font-medium">Stage {data.stage}</span>
                  </motion.div>
                  <motion.h2
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.2 }}
                    className="text-2xl font-bold text-white mb-1"
                  >
                    {data.name}
                  </motion.h2>
                  <motion.p
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.25 }}
                    className="text-white/80 text-sm"
                  >
                    {data.tagline}
                  </motion.p>
                </div>
              </div>
            </div>

            {/* Content */}
            <div className="flex-1 px-6 py-5 overflow-y-auto scrollbar-chat-hover">
              {/* Description */}
              <motion.p
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 }}
                className="text-slate-300 text-sm leading-relaxed mb-6"
              >
                {data.description}
              </motion.p>

              {/* Features Grid */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.35 }}
                className="mb-6"
              >
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
                  Key Features
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {data.features.map((feature, i) => (
                    <motion.div
                      key={feature.title}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.4 + i * 0.1 }}
                      className="p-3 rounded-xl bg-white/5 border border-white/5 hover:border-white/10 transition-colors"
                    >
                      <div
                        className="w-8 h-8 rounded-lg flex items-center justify-center mb-2"
                        style={{ backgroundColor: `${data.color}20`, color: data.color }}
                      >
                        {feature.icon}
                      </div>
                      <h4 className="text-sm font-semibold text-white mb-1">{feature.title}</h4>
                      <p className="text-xs text-slate-400 leading-relaxed">{feature.description}</p>
                    </motion.div>
                  ))}
                </div>
              </motion.div>

              {/* Capabilities */}
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.6 }}
                className="mb-6"
              >
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
                  Capabilities
                </h3>
                <div className="flex flex-wrap gap-2">
                  {data.capabilities.map((cap, i) => (
                    <motion.span
                      key={cap}
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: 0.65 + i * 0.05 }}
                      className="px-3 py-1.5 text-xs rounded-full border"
                      style={{
                        backgroundColor: `${data.color}10`,
                        borderColor: `${data.color}30`,
                        color: data.color,
                      }}
                    >
                      {cap}
                    </motion.span>
                  ))}
                </div>
              </motion.div>

              {/* Limitations (if any) */}
              {data.limitations && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.75 }}
                  className="mb-6"
                >
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
                    Limitations
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {data.limitations.map((lim, i) => (
                      <span
                        key={i}
                        className="px-3 py-1.5 text-xs rounded-full bg-slate-800/50 border border-slate-700/50 text-slate-400"
                      >
                        {lim}
                      </span>
                    ))}
                  </div>
                </motion.div>
              )}

              {/* Best For */}
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.8 }}
                className="p-4 rounded-xl bg-gradient-to-r from-white/5 to-transparent border border-white/5"
              >
                <div className="flex items-start gap-3">
                  <div
                    className="flex-shrink-0 p-2 rounded-lg"
                    style={{ backgroundColor: `${data.color}20` }}
                  >
                    <IconArrowRight className="w-4 h-4" style={{ color: data.color }} />
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-white mb-1">Best For</h4>
                    <p className="text-sm text-slate-400">{data.bestFor}</p>
                  </div>
                </div>
              </motion.div>

              {/* Agent Architecture Toggle */}
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.85 }}
                className="mt-6"
              >
                <button
                  onClick={() => {
                    setShowGraph(!showGraph);
                    // Reset to primary each time it is opened (helps if the SVG gets re-added later)
                    setGraphSrc(graphPath);
                  }}
                  className="flex items-center gap-2 text-sm font-medium transition-colors hover:opacity-80"
                  style={{ color: data.color }}
                >
                  <IconHierarchy2 className="w-4 h-4" />
                  {showGraph ? "Hide" : "View"} Agent Architecture
                  <motion.span
                    animate={{ rotate: showGraph ? 180 : 0 }}
                    transition={{ duration: 0.2 }}
                  >
                    ▼
                  </motion.span>
                </button>
                
                <AnimatePresence>
                  {showGraph && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.3 }}
                      className="mt-4 overflow-hidden"
                    >
                      <div className="p-4 rounded-xl bg-white/5 border border-white/10">
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
                          Agent Architecture Diagram
                        </h4>
                        <div className="flex justify-center bg-white rounded-lg p-3">
                          <img
                            src={graphSrc}
                            alt={`Stage ${stage} Agent Architecture`}
                            className="max-w-full h-auto max-h-80 object-contain"
                            onError={() => {
                              if (graphFallbackPath && graphSrc !== graphFallbackPath) {
                                setGraphSrc(graphFallbackPath);
                              }
                            }}
                          />
                        </div>
                        <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-400">
                          <div className="flex items-center gap-1.5">
                            <span className="w-3 h-3 rounded bg-[#FFFFCC] border border-[#B8860B]"></span>
                            Agents
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="w-3 h-3 rounded-full bg-[#CCFFCC] border border-[#228B22]"></span>
                            Tools
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="w-3 h-3 rounded-full bg-[#FFE4B5] border border-[#FF8C00]"></span>
                            Human Checkpoint
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

// Quick tooltip content for hover
export const getStageQuickInfo = (stage: 1 | 2 | 3 | 4 | 5) => {
  const data = stageDataMap[stage];
  return {
    name: data.name,
    tagline: data.tagline,
    features: data.features.map((f) => f.title),
    color: data.color,
  };
};

