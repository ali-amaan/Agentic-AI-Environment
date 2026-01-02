/**
 * Design System Documentation Page
 * 
 * A comprehensive documentation of the research-informed design system,
 * development journey, and component evolution over a 4-month period
 * following the Double Diamond methodology.
 */

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FloatingDock } from "../components/ui/FloatingDock";
import type { DockItem } from "../components/ui/FloatingDock";
import {
  IconHome,
  IconDatabase,
  IconBrain,
  IconPalette,
  IconTimeline,
  IconDiamonds,
  IconCode,
  IconUsers,
  IconQuote,
  IconColorSwatch,
  IconTypography,
  IconLayoutGrid,
  IconBrandGithub,
  IconFileText,
  IconArrowRight,
  IconCheck,
  IconX,
  IconMessageCircle,
  IconTool,
  IconRobot,
  IconGraph,
  IconChartBar,
  IconBrandReact,
  IconBrandTypescript,
  IconBrandPython,
  IconBrandTailwind,
  IconApi,
  IconNetwork,
  IconBulb,
  IconTarget,
  IconComponents,
  IconSparkles,
  IconEye,
  IconBrandFramerMotion,
  IconDatabase as IconDatabaseIcon,
  IconBrandOpenai,
  IconBrandVscode,
  IconTerminal2,
  IconWand,
  IconPhoto,
  IconMaximize,
} from "@tabler/icons-react";

// ============================================================================
// TIMELINE DATA
// ============================================================================

const timelineData = [
  {
    month: "Month 1",
    dateRange: "September 2024",
    phase: "Discover",
    phaseColor: "#3B82F6",
    title: "Research & Foundation",
    description: "Initial research phase focusing on understanding AI autonomy levels and organizational analysis needs.",
    milestones: [
      "Literature review on Sheridan's levels of automation",
      "Phase 1 stakeholder interviews conducted",
      "Initial system architecture defined",
      "Technology stack evaluation begun",
    ],
    components: ["Project scaffolding", "Basic routing setup"],
    insights: "Interview feedback highlighted need for transparency in AI decision-making and human oversight capabilities.",
    figureCaption: "Figure 1: Initial wireframes and system architecture diagrams from the discovery phase.",
  },
  {
    month: "Month 2",
    dateRange: "October 2024",
    phase: "Define",
    phaseColor: "#8B5CF6",
    title: "Architecture & Core Components",
    description: "Defining the core system requirements and building foundational components.",
    milestones: [
      "5-stage autonomy framework finalized",
      "WebSocket real-time communication implemented",
      "Core state management with Zustand",
      "GraphRAG integration architecture designed",
    ],
    components: ["FloatingDock", "ChatInterface", "StageSelector", "MessageBubble"],
    insights: "Researchers emphasized need for detailed activity logging and the ability to trace agent reasoning.",
    figureCaption: "Figure 2: Core component architecture showing the messaging and state management flow.",
  },
  {
    month: "Month 3",
    dateRange: "November 2024",
    phase: "Develop",
    phaseColor: "#8B5CF6",
    title: "Multi-Agent & HIL Systems",
    description: "Building and iterating on multi-agent architectures with human-in-the-loop capabilities.",
    milestones: [
      "Stage 3 HIL single-agent implementation",
      "Stage 4 autonomous multi-agent system",
      "Stage 5 HIL multi-agent orchestration",
      "Agent work thread visualization",
    ],
    components: ["ThinkingIndicator", "AgentWorkThread", "ApprovalRequest", "TeamModal"],
    insights: "Business users requested clearer progress indicators and the ability to guide agent decisions at key points.",
    figureCaption: "Figure 3: Multi-agent orchestration UI showing parallel agent work threads and delegation patterns.",
  },
  {
    month: "Month 4",
    dateRange: "December 2024",
    phase: "Deliver",
    phaseColor: "#10B981",
    title: "Refinement & Polish",
    description: "Validating findings through comparative analysis and refining the user experience.",
    milestones: [
      "Knowledge graph visualization integrated",
      "Session export and PDF generation",
      "Performance optimizations",
      "Comprehensive design system documentation",
    ],
    components: ["KnowledgeGraphViz", "SessionReportPdf", "MarkdownRenderer", "DatasetPreview"],
    insights: "Data analysts valued the ability to export sessions and the visual representation of agent knowledge graphs.",
    figureCaption: "Figure 4: Final polished interface with knowledge graph visualization and export capabilities.",
  },
];

// ============================================================================
// PRECISE REPO METRICS (computed from frontend/src + backend/app, non-empty LOC)
// ============================================================================

const repoMetrics = {
  developmentPeriod: "4 Months",
  interviewParticipants: 7,
  autonomyStages: 5,
  uiComponentsBuilt: 34, // frontend/src/components/**/*.tsx
  apiEndpointsBuilt: 24, // backend/app FastAPI decorators
  linesOfCode: 29137, // non-empty lines in frontend/src + backend/app
  packagesAndLibraries: 50, // unique names across frontend/package.json + backend/requirements.txt
} as const;

// Exact package/library inventory (as of current repo state)
const packageInventory = {
  frontendDependencies: [
    "@neo4j-nvl/base",
    "@neo4j-nvl/interaction-handlers",
    "@neo4j-nvl/react",
    "@react-pdf/renderer",
    "@tabler/icons-react",
    "@types/plotly.js",
    "clsx",
    "framer-motion",
    "html2canvas",
    "lucide-react",
    "motion",
    "nanoid",
    "plotly.js",
    "react",
    "react-dom",
    "react-markdown",
    "react-plotly.js",
    "react-router-dom",
    "remark-gfm",
    "tailwind-merge",
    "zustand",
  ],
  frontendDevDependencies: [
    "@eslint/js",
    "@types/node",
    "@types/react",
    "@types/react-dom",
    "@vitejs/plugin-react",
    "autoprefixer",
    "eslint",
    "eslint-plugin-react-hooks",
    "eslint-plugin-react-refresh",
    "globals",
    "postcss",
    "tailwindcss",
    "typescript",
    "typescript-eslint",
    "vite",
  ],
  backendRequirements: [
    "duckduckgo-search",
    "fastapi",
    "graphviz",
    "httpx",
    "matplotlib",
    "openai",
    "openai-agents",
    "openpyxl",
    "pandas",
    "pydantic",
    "python-dotenv",
    "reportlab",
    "uvicorn",
    "websockets",
  ],
} as const;

const Collapsible = ({
  title,
  subtitle,
  defaultOpen = false,
  children,
}: {
  title: string;
  subtitle?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-xl bg-white/[0.02] border border-white/5 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-4 px-5 py-4 hover:bg-white/[0.03] transition-colors text-left"
      >
        <div className="min-w-0">
          <div className="text-sm text-white truncate">{title}</div>
          {subtitle && <div className="text-[10px] text-slate-500 mt-0.5">{subtitle}</div>}
        </div>
        <div className="shrink-0 text-[10px] font-mono text-slate-500 border border-white/10 rounded px-2 py-1">
          {open ? "Hide" : "Show"}
        </div>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <div className="px-5 pb-5 pt-1 border-t border-white/5">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

// ============================================================================
// TECHNOLOGY EVOLUTION DATA
// ============================================================================

const techEvolution = {
  frontend: {
    title: "Frontend Stack",
    current: [
      { name: "React 19", description: "Latest React with concurrent features", icon: IconBrandReact },
      { name: "TypeScript", description: "Type-safe development", icon: IconBrandTypescript },
      { name: "Vite", description: "Fast build tooling", icon: IconSparkles },
      { name: "Tailwind CSS", description: "Utility-first styling", icon: IconBrandTailwind },
      { name: "Framer Motion", description: "Fluid animations", icon: IconBrandFramerMotion },
      { name: "Zustand", description: "Lightweight state management", icon: IconDatabaseIcon },
    ],
    discarded: [
      { name: "Redux", reason: "Too much boilerplate for project scope" },
      { name: "Next.js", reason: "Expensive and not necessary for this project" },
      { name: "styled-components", reason: "Tailwind provides better DX and smaller bundle" },
      { name: "Create React App", reason: "Vite offers faster HMR and build times" },
    ],
  },
  backend: {
    title: "Backend Stack",
    current: [
      { name: "FastAPI", description: "Modern Python web framework", icon: IconApi },
      { name: "Python 3.11+", description: "Latest Python features", icon: IconBrandPython },
      { name: "OpenAI Agents SDK", description: "Multi-agent orchestration", icon: IconRobot },
      { name: "Graphiti", description: "GraphRAG knowledge graphs", icon: IconGraph },
      { name: "WebSockets", description: "Real-time bidirectional communication", icon: IconNetwork },
    ],
    discarded: [
      { name: "LangChain", reason: "OpenAI Agents SDK provides cleaner multi-agent patterns" },
      { name: "CrewAI", reason: "Custom orchestration better suited for research needs" },
      { name: "REST polling", reason: "WebSockets enable true real-time updates" },
      { name: "flowise", reason: "Not suitable for this project" },
      { name: "n8n", reason: "Very complex and overkill for this project" },
    ],
  },
  visualization: {
    title: "Visualization & Export",
    current: [
      { name: "Plotly.js", description: "Interactive data visualization", icon: IconChartBar },
      { name: "React-PDF", description: "PDF generation", icon: IconFileText },
      { name: "Neo4j NVL", description: "Graph visualization", icon: IconGraph },
    ],
    discarded: [
      { name: "Chart.js", reason: "Plotly offers better interactivity for research data" },
      { name: "D3.js", reason: "Neo4j NVL better suited for knowledge graph rendering" },
    ],
  },
};

// ============================================================================
// COMPONENT SHOWCASE DATA
// ============================================================================

const componentShowcase = [
  {
    name: "FloatingDock",
    category: "Navigation",
    description: "macOS-style dock navigation with fluid hover animations and responsive mobile variant.",
    features: ["Magnetic cursor effect", "Spring physics animations", "Responsive breakpoints"],
    designDecision: "Inspired by Aceternity UI patterns, provides intuitive navigation that scales with icon magnification on hover.",
    color: "#3B82F6",
  },
  {
    name: "ChatInterface",
    category: "Communication",
    description: "Real-time messaging interface with unified timeline of messages, thinking states, and agent work.",
    features: ["Streaming message display", "Thinking indicator integration", "Auto-scroll management"],
    designDecision: "Unified timeline approach shows all agent activity in context, improving transparency.",
    color: "#10B981",
  },
  {
    name: "ThinkingIndicator",
    category: "Feedback",
    description: "Expandable panel showing agent reasoning process with step-by-step thinking history.",
    features: ["Collapsible steps", "Real-time streaming", "History retention"],
    designDecision: "Based on interview feedback requesting visibility into AI reasoning process.",
    color: "#8B5CF6",
  },
  {
    name: "TeamModal",
    category: "Configuration",
    description: "Agent team selection interface for multi-agent stages with skill visualizations.",
    features: ["Skill bars", "Tool badges", "Selection persistence"],
    designDecision: "Card-based selection allows users to understand agent capabilities before assembly.",
    color: "#F59E0B",
  },
  {
    name: "AgentWorkThread",
    category: "Visualization",
    description: "Tracks specialist agent work lifecycle from delegation to completion.",
    features: ["Tool call tracking", "Status indicators", "Expandable details"],
    designDecision: "Provides granular visibility into parallel agent work for research analysis.",
    color: "#EF4444",
  },
  {
    name: "ApprovalRequest",
    category: "HIL",
    description: "Human-in-the-loop decision interface with options, recommendations, and risk levels.",
    features: ["Multi-option selection", "Risk indicators", "Additional instructions"],
    designDecision: "Structured format ensures users make informed decisions at critical points.",
    color: "#F97316",
  },
  {
    name: "KnowledgeGraphViz",
    category: "Visualization",
    description: "Interactive knowledge graph visualization showing entities and relationships.",
    features: ["Force-directed layout", "Node filtering", "Relationship display"],
    designDecision: "Visual representation of GraphRAG memory aids understanding of agent knowledge.",
    color: "#EC4899",
  },
  {
    name: "MarkdownRenderer",
    category: "Content",
    description: "Rich markdown rendering with syntax highlighting, tables, and interactive elements.",
    features: ["Code highlighting", "GFM support", "Custom components"],
    designDecision: "Supports complex agent outputs including code, tables, and formatted text.",
    color: "#06B6D4",
  },
];

// ============================================================================
// INTERVIEW FEEDBACK DATA
// ============================================================================

const interviewFeedback = [
  {
    role: "AI Expert",
    icon: IconRobot,
    color: "#8B5CF6",
    feedback: "The system needs clear boundaries between autonomy levels. Users should understand exactly what each stage can and cannot do independently.",
    influence: "Led to the 5-stage framework with explicit autonomy metrics displayed on the Welcome page.",
  },
  {
    role: "Researcher",
    icon: IconBulb,
    color: "#3B82F6",
    feedback: "I need to see the reasoning process, not just the final output. Understanding how the AI arrived at conclusions is critical for research validity.",
    influence: "Implemented ThinkingIndicator with expandable reasoning steps and full thinking history.",
  },
  {
    role: "Business Owner",
    icon: IconTarget,
    color: "#10B981",
    feedback: "Control is essential. I want to approve major decisions and be able to guide the analysis direction without losing efficiency.",
    influence: "Human-in-the-loop stages (3 & 5) with ApprovalRequest component for critical decision points.",
  },
  {
    role: "Consultant",
    icon: IconUsers,
    color: "#F59E0B",
    feedback: "The interface should be intuitive enough that I can focus on the insights, not on learning how to use the tool.",
    influence: "Streamlined navigation with FloatingDock and progressive disclosure of advanced features.",
  },
  {
    role: "Data Analyst",
    icon: IconChartBar,
    color: "#EF4444",
    feedback: "Export capabilities are crucial. I need to share findings with stakeholders who won't use the system directly.",
    influence: "Session export to PDF with full conversation history, visualizations, and metadata.",
  },
];

// ============================================================================
// DESIGN SYSTEM DATA
// ============================================================================

const colorPalette = {
  stages: [
    { name: "Stage 1", color: "#3B82F6", label: "Blue-500", usage: "Reactive Baseline" },
    { name: "Stage 2", color: "#F59E0B", label: "Amber-500", usage: "Tool-Augmented" },
    { name: "Stage 3", color: "#F97316", label: "Orange-500", usage: "HIL Single-Agent" },
    { name: "Stage 4", color: "#EF4444", label: "Red-500", usage: "Autonomous MAS" },
    { name: "Stage 5", color: "#8B5CF6", label: "Purple-500", usage: "HIL Multi-Agent" },
  ],
  semantic: [
    { name: "Primary", color: "#8B5CF6", usage: "Brand accent, key actions" },
    { name: "Success", color: "#10B981", usage: "Positive states, completion" },
    { name: "Warning", color: "#F59E0B", usage: "Caution, pending states" },
    { name: "Error", color: "#EF4444", usage: "Errors, destructive actions" },
    { name: "Info", color: "#3B82F6", usage: "Informational elements" },
  ],
  surfaces: [
    { name: "Background", color: "#0a0f1a", usage: "Page background" },
    { name: "Card", color: "rgba(255,255,255,0.02)", usage: "Elevated surfaces" },
    { name: "Border", color: "rgba(255,255,255,0.05)", usage: "Subtle divisions" },
    { name: "Text Primary", color: "#f8fafc", usage: "Main text" },
    { name: "Text Secondary", color: "#94a3b8", usage: "Supporting text" },
  ],
};

const typography = {
  families: [
    { name: "Inter", usage: "Primary UI text", sample: "The quick brown fox" },
    { name: "SF Mono / Fira Code", usage: "Code, labels, metrics", sample: "const agent = new Agent()" },
  ],
  scale: [
    { size: "text-xs", px: "12px", usage: "Captions, labels" },
    { size: "text-sm", px: "14px", usage: "Body text, descriptions" },
    { size: "text-base", px: "16px", usage: "Default body" },
    { size: "text-lg", px: "18px", usage: "Lead paragraphs" },
    { size: "text-xl", px: "20px", usage: "Section headers" },
    { size: "text-2xl", px: "24px", usage: "Page headers" },
    { size: "text-4xl", px: "36px", usage: "Hero titles" },
  ],
};

// ============================================================================
// REFERENCES DATA
// ============================================================================

const references = {
  repositories: [
    {
      name: "Graphiti",
      url: "https://github.com/getzep/graphiti",
      description: "Temporal knowledge graph library for AI agents with bi-temporal data model and hybrid retrieval.",
    },
    {
      name: "OpenAI Agents SDK",
      url: "https://github.com/openai/openai-agents-python",
      description: "Official SDK for building multi-agent systems with OpenAI models.",
    },
    {
      name: "Aceternity UI",
      url: "https://ui.aceternity.com",
      description: "Inspiration for the FloatingDock component and glassmorphic design patterns.",
    },
  ],
  research: [
    {
      title: "Levels of Automation",
      author: "Sheridan & Verplank (1978)",
      description: "Foundational taxonomy of automation levels from fully manual to fully automatic.",
      relevance: "Informed the 5-stage autonomy framework used in this research platform.",
    },
    {
      title: "GraphRAG: Unlocking LLM Discovery",
      author: "Microsoft Research (2024)",
      description: "Graph-based retrieval augmented generation for improved context and reasoning.",
      relevance: "Basis for Graphiti integration enabling persistent agent memory.",
    },
    {
      title: "Human-in-the-Loop Machine Learning",
      author: "Monarch (2021)",
      description: "Principles for effective human oversight in AI systems.",
      relevance: "Guided the design of approval request and guidance interfaces.",
    },
    {
      title: "Multi-Agent Collaboration",
      author: "Park et al. (2023)",
      description: "Architectures for collaborative AI agents in complex tasks.",
      relevance: "Influenced the manager-specialist delegation pattern in Stage 4-5.",
    },
  ],
};

// Post-2023 UI/UX references focused on AI systems & generative interfaces
const uxAiReferences = [
  {
    title: "Beyond Automation: How UI/UX Designers Perceive AI as a Creative Partner in Divergent Thinking",
    year: "2025",
    url: "https://arxiv.org/abs/2501.18778",
    why: "Design workflow impacts + collaboration patterns with AI.",
  },
  {
    title: "SpecifyUI: Supporting Iterative UI Design Intent Expression via Structured Specs + Generative AI",
    year: "2025",
    url: "https://arxiv.org/abs/2509.07334",
    why: "Iterative UI specification patterns and intent refinement.",
  },
  {
    title: "The state of AI in UX design: What’s working today (and what isn’t)",
    year: "2025",
    url: "https://blog.logrocket.com/ux-design/state-of-ai-for-ux-design/",
    why: "Practitioner-oriented synthesis of AI UX patterns and pitfalls.",
  },
  {
    title: "AI in UX Design: Principles, Tools & Examples",
    year: "2025",
    url: "https://www.ramotion.com/blog/ai-in-ux-design/",
    why: "Design principles and examples for integrating AI into user experiences.",
  },
  {
    title: "AI in UI/UX (curated reference collection)",
    year: "2025",
    url: "https://www.behance.net/gallery/226672877/AI-in-UIUX",
    why: "Curated set of AI-in-design references and examples.",
  },
  {
    title: "Graphiti Documentation (temporal KG for agents)",
    year: "2024",
    url: "https://help.getzep.com/graphiti/graphiti/overview",
    why: "Knowledge-graph grounding patterns used by agents in this app.",
  },
];

// Interaction & motion references used specifically for UI feedback, transitions, and perceived responsiveness
const interactionMotionReferences = [
  {
    title: "Guidelines for human-AI interaction",
    year: "2019",
    url: "https://dl.acm.org/doi/abs/10.1145/3290605.3300233",
    why: "Actionable guidelines for transparency, feedback timing, error recovery, and calibrated trust in AI-infused UIs.",
  },
  {
    title: "Animated transitions in statistical data graphics",
    year: "2007",
    url: "https://ieeexplore.ieee.org/abstract/document/4376146/",
    why: "Evidence-based principles for using motion to preserve object constancy and reduce disorientation across state/view changes.",
  },
  {
    title: "Shorter wait times: The effects of various loading screens on perceived performance",
    year: "2016",
    url: "https://dl.acm.org/doi/abs/10.1145/2851581.2892308",
    why: "Empirical results on how loading screen design (including animation) influences perceived wait/performance.",
  },
  {
    title: "The online waiting experience: Using temporal information and distractors to make online waits feel shorter",
    year: "2017",
    url: "https://aisel.aisnet.org/jais/vol18/iss3/1/",
    why: "Shows how temporal cues and distractors can reduce perceived waiting time in online interactions.",
  },
];

// ============================================================================
// UI GALLERY SCREENSHOTS
// ============================================================================

const uiGalleryScreenshots = [
  // === Modals & Dialogs ===
  {
    src: "/design-assets/Start New Session Modal Approval Component.png",
    caption: "Start New Session Modal",
    description: "Confirmation dialog for clearing analysis history while preserving uploaded datasets with approve/cancel actions.",
    category: "Modals",
  },
  {
    src: "/design-assets/Dataset Preview Modal Component.png",
    caption: "Dataset Preview Modal",
    description: "Rich dataset inspection component showing row/column counts, column types, and sample data preview table.",
    category: "Data Management",
  },
  {
    src: "/design-assets/Team Selection Modal Component.png",
    caption: "Team Selection Modal",
    description: "Agent selection interface with skill visualizations, tool badges, role descriptions, and team composition preview.",
    category: "Multi-Agent",
  },

  // === Data Management ===
  {
    src: "/design-assets/Data Page with Selected Dataset.png",
    caption: "Data Page with Selected Dataset",
    description: "Dataset library view showing loaded dataset card with metadata, size info, and action buttons (preview, unload, delete).",
    category: "Data Management",
  },
  {
    src: "/design-assets/Data Page with Upload Dataset Expanded.png",
    caption: "Data Page with Upload Expanded",
    description: "Dataset management page with expanded upload dropzone for drag-and-drop CSV file upload functionality.",
    category: "Data Management",
  },

  // === Chat Interface & Input ===
  {
    src: "/design-assets/Input Bar component with AI Suggestions.png",
    caption: "Input Bar with AI Suggestions",
    description: "Context-aware chat input showing smart query suggestions based on loaded dataset columns and analysis patterns.",
    category: "Chat Interface",
  },
  {
    src: "/design-assets/Reasoning Depth Selector Component on Input Bar.png",
    caption: "Reasoning Depth Selector",
    description: "Three-tier reasoning mode selector (Quick/Balanced/Deep) integrated into the input bar for analysis depth control.",
    category: "Configuration",
  },
  {
    src: "/design-assets/Basic Agentic AI Environment Simple.png",
    caption: "Basic Agentic AI Environment",
    description: "Clean chat interface in Stage 1 reactive mode with minimal UI, ready state indicator, and smart suggestions.",
    category: "Stage Indicators",
  },

  // === Human-in-the-Loop Components ===
  {
    src: "/design-assets/Human in the Loop Component Simple.png",
    caption: "HIL Approval Request (Simple)",
    description: "Human-in-the-loop approval component showing proposed action with approve/reject options for human oversight.",
    category: "HIL Components",
  },
  {
    src: "/design-assets/Human in the Loop Component Expanded with Options.png",
    caption: "HIL Approval Request (Expanded)",
    description: "Full HIL component with multiple options, risk indicators, recommendations, and custom instructions field.",
    category: "HIL Components",
  },

  // === Agent Execution - Stage 3 ===
  {
    src: "/design-assets/Runtime Agent 3 Execution with Thinking.png",
    caption: "Stage 3 Execution with Thinking",
    description: "Single-agent HIL mode showing real-time thinking indicator with reasoning steps and processing state.",
    category: "Stage 3",
  },
  {
    src: "/design-assets/Runtime Agent 3 Execution with Activity Log Panel.png",
    caption: "Stage 3 with Activity Log",
    description: "Stage 3 execution view with expanded activity log panel showing agent lifecycle events and tool calls.",
    category: "Stage 3",
  },

  // === Agent Execution - Stage 4 (Autonomous Multi-Agent) ===
  {
    src: "/design-assets/Runtime Agent 4 Execution & Multiple Team Members.png",
    caption: "Stage 4 Multi-Agent Execution",
    description: "Autonomous multi-agent orchestration with Manager delegating to specialist agents working in parallel.",
    category: "Multi-Agent",
  },
  {
    src: "/design-assets/Runtime Agent 4 Execution & Multiple Team Members with Activity Log Panel.png",
    caption: "Stage 4 with Activity Log",
    description: "Stage 4 execution showing parallel agent work threads alongside real-time activity log sidebar.",
    category: "Multi-Agent",
  },
  {
    src: "/design-assets/Runtime Agent 4 Execution & Multiple Team Members with Activity Log Panel & Expanded Thinking.png",
    caption: "Stage 4 Full View (Expanded)",
    description: "Complete Stage 4 dashboard with agent threads, activity log, and expanded thinking panel showing reasoning.",
    category: "Multi-Agent",
  },

  // === Agent Execution - Stage 5 (HIL Multi-Agent) ===
  {
    src: "/design-assets/Runtime Agent 5 Execution & Multiple Team Members with Activity Log Panel.png",
    caption: "Stage 5 HIL Multi-Agent",
    description: "Human-in-the-loop multi-agent mode with approval checkpoints, parallel specialist execution, and activity log.",
    category: "Multi-Agent",
  },

  // === Transparency & Activity Logs ===
  {
    src: "/design-assets/Agent Activity Log Panel.png",
    caption: "Agent Activity Log Panel",
    description: "Real-time activity feed showing chronological agent events, tool calls, approvals, and status updates.",
    category: "Transparency",
  },
  {
    src: "/design-assets/Agent Activity Log Panel 2.png",
    caption: "Activity Log (Detailed View)",
    description: "Expanded activity log with trace details, stream events, API requests, and code execution status.",
    category: "Transparency",
  },

  // === Team & Navigation ===
  {
    src: "/design-assets/Team Members Profile Icons.png",
    caption: "Team Member Avatars",
    description: "Compact avatar stack showing active specialist agents with emoji icons and overflow indicator for team visibility.",
    category: "Multi-Agent",
  },
  {
    src: "/design-assets/Stage Switch Animated Transition Screen Effect.png",
    caption: "Stage Transition Animation",
    description: "Animated screen effect during stage switching with visual feedback for autonomy level changes.",
    category: "Transitions",
  },
  {
    src: "/design-assets/Screenshot 2025-12-30 at 17.09.05.png",
    caption: "Agent Avatar Stack",
    description: "Compact team visualization showing active specialist agents with overflow indicator (+N more).",
    category: "Multi-Agent",
  },
  {
    src: "/design-assets/Screenshot 2025-12-30 at 17.09.41.png",
    caption: "FloatingDock Navigation",
    description: "macOS-style dock with stage selectors, refresh action, and magnetic hover effect with tooltips.",
    category: "Navigation",
  },
];

// ============================================================================
// MAIN COMPONENT
// ============================================================================

export const Design = () => {
  const navigate = useNavigate();
  const [lightboxImage, setLightboxImage] = useState<{ src: string; caption: string; description: string } | null>(null);

  // Handle ESC key to close lightbox
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && lightboxImage) {
        setLightboxImage(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [lightboxImage]);

  const allPackages = useMemo(() => {
    const unique = new Set<string>();
    for (const p of packageInventory.frontendDependencies) unique.add(p.toLowerCase());
    for (const p of packageInventory.frontendDevDependencies) unique.add(p.toLowerCase());
    for (const p of packageInventory.backendRequirements) unique.add(p.toLowerCase());
    return Array.from(unique).sort();
  }, []);

  const dockItems: DockItem[] = [
    { title: "Home", icon: <IconHome className="w-full h-full" />, onClick: () => navigate("/") },
    { title: "Dataset", icon: <IconDatabase className="w-full h-full" />, onClick: () => navigate("/data") },
    { title: "Analysis", icon: <IconBrain className="w-full h-full" />, onClick: () => navigate("/analysis") },
    { title: "Design", icon: <IconPalette className="w-full h-full" />, onClick: () => navigate("/design"), active: true },
  ];

  return (
    <div className="relative min-h-screen">
      {/* Background */}
      <div className="fixed inset-0 -z-10">
        <div className="absolute inset-0 bg-[#0a0f1a]" />
        <div 
          className="absolute inset-0 opacity-[0.03]"
          style={{
            backgroundImage: `
              linear-gradient(rgba(255,255,255,0.1) 1px, transparent 1px),
              linear-gradient(90deg, rgba(255,255,255,0.1) 1px, transparent 1px)
            `,
            backgroundSize: '60px 60px',
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-[#0a0f1a]" />
      </div>

      {/* Navigation */}
      <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50">
        <FloatingDock items={dockItems} />
      </div>

      {/* ====================================================================
          HERO SECTION
          ==================================================================== */}
      <section className="relative pt-24 pb-12 px-4">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center justify-center gap-2 mb-6"
          >
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.03] border border-white/5">
              <IconPalette className="w-3.5 h-3.5 text-purple-400" />
              <span className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">Design Documentation</span>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="text-center mb-8"
          >
            <h1 className="text-4xl md:text-5xl lg:text-6xl font-light text-white mb-4 tracking-tight">
              Research-Informed
              <span className="block font-medium bg-gradient-to-r from-purple-400 via-pink-400 to-orange-400 bg-clip-text text-transparent">
                Design System
              </span>
            </h1>
            <p className="text-base md:text-lg text-slate-400 max-w-2xl mx-auto font-light leading-relaxed">
              A comprehensive documentation of the iterative design process, technology evolution, 
              and component architecture developed over 4 months following the Double Diamond methodology.
            </p>
          </motion.div>

          {/* Quick stats */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="mt-8"
          >
            <div className="grid grid-cols-2 md:grid-cols-7 gap-4 max-w-6xl mx-auto">
              {[
                { label: "Development", value: repoMetrics.developmentPeriod },
                { label: "Interviews", value: String(repoMetrics.interviewParticipants) },
                { label: "Autonomy Stages", value: String(repoMetrics.autonomyStages) },
                { label: "UI Components", value: String(repoMetrics.uiComponentsBuilt) },
                { label: "API Endpoints", value: String(repoMetrics.apiEndpointsBuilt) },
                { label: "Packages", value: String(repoMetrics.packagesAndLibraries) },
                { label: "LOC (App)", value: repoMetrics.linesOfCode.toLocaleString("en-US") },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="text-center rounded-xl bg-white/[0.02] border border-white/5 px-3 py-3"
                >
                  <div className="text-xl md:text-2xl font-light text-white">{stat.value}</div>
                  <div className="text-[10px] font-mono text-slate-500 uppercase tracking-wider">{stat.label}</div>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Packages & Libraries (collapsible inventory) */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.25 }}
            className="max-w-6xl mx-auto mt-6"
          >
            <Collapsible
              title={`Packages & Libraries (total unique: ${repoMetrics.packagesAndLibraries})`}
              subtitle="Exact inventory from frontend/package.json + backend/requirements.txt"
            >
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <div className="text-[11px] font-mono text-slate-500 uppercase tracking-wider">
                    Frontend deps ({packageInventory.frontendDependencies.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {packageInventory.frontendDependencies.map((p) => (
                      <span
                        key={p}
                        className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/5 text-slate-400 border border-white/5"
                      >
                        {p}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="text-[11px] font-mono text-slate-500 uppercase tracking-wider">
                    Frontend dev ({packageInventory.frontendDevDependencies.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {packageInventory.frontendDevDependencies.map((p) => (
                      <span
                        key={p}
                        className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/5 text-slate-400 border border-white/5"
                      >
                        {p}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="text-[11px] font-mono text-slate-500 uppercase tracking-wider">
                    Backend (pip) ({packageInventory.backendRequirements.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {packageInventory.backendRequirements.map((p) => (
                      <span
                        key={p}
                        className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/5 text-slate-400 border border-white/5"
                      >
                        {p}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-white/5">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-[11px] font-mono text-slate-500 uppercase tracking-wider">
                    Unique (normalized) list ({allPackages.length})
                  </div>
                  <span className="text-[10px] text-slate-600">
                    Used for the hero “Packages” stat
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {allPackages.map((p) => (
                    <span
                      key={p}
                      className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/[0.03] text-slate-500 border border-white/5"
                    >
                      {p}
                    </span>
                  ))}
                </div>
              </div>
            </Collapsible>
          </motion.div>

          {/* Technology Icons */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="flex flex-wrap justify-center gap-4 mt-8"
          >
            {[
              { icon: IconBrandOpenai, label: "OpenAI", color: "#10A37F" },
              { icon: IconBrandReact, label: "React", color: "#61DAFB" },
              { icon: IconBrandTypescript, label: "TypeScript", color: "#3178C6" },
              { icon: IconBrandPython, label: "Python", color: "#3776AB" },
              { icon: IconBrandTailwind, label: "Tailwind", color: "#06B6D4" },
              { icon: IconGraph, label: "Neo4j", color: "#008CC1" },
              { icon: IconBrandFramerMotion, label: "Framer", color: "#BB4B96" },
              { icon: IconApi, label: "FastAPI", color: "#009688" },
            ].map((tech, i) => (
              <motion.div
                key={tech.label}
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.4 + i * 0.05 }}
                className="flex flex-col items-center gap-1 p-3 rounded-lg bg-white/[0.02] border border-white/5 hover:bg-white/[0.04] transition-all"
              >
                <tech.icon className="w-6 h-6" style={{ color: tech.color }} />
                <span className="text-[9px] font-mono text-slate-500">{tech.label}</span>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* ====================================================================
          DEVELOPMENT TIMELINE SECTION
          ==================================================================== */}
      <section className="relative px-4 py-16">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-12"
          >
            <div className="flex items-center justify-center gap-2 mb-4">
              <IconTimeline className="w-4 h-4 text-slate-500" />
              <span className="text-[11px] font-mono text-slate-500 uppercase tracking-wider">Development Journey</span>
            </div>
            <h2 className="text-2xl md:text-3xl font-light text-white mb-3">
              4-Month Development Timeline
            </h2>
            <p className="text-sm text-slate-400 max-w-xl mx-auto">
              From initial research through iterative development to final delivery
            </p>
          </motion.div>

          {/* Timeline */}
          <div className="relative">
            {/* Vertical line */}
            <div className="absolute left-4 md:left-1/2 top-0 bottom-0 w-px bg-gradient-to-b from-blue-500/50 via-purple-500/50 to-emerald-500/50" />

            {timelineData.map((item, index) => (
              <motion.div
                key={item.month}
                initial={{ opacity: 0, x: index % 2 === 0 ? -20 : 20 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ delay: index * 0.1 }}
                className={`relative flex items-start gap-8 mb-12 ${
                  index % 2 === 0 ? "md:flex-row" : "md:flex-row-reverse"
                }`}
              >
                {/* Timeline dot */}
                <div 
                  className="absolute left-4 md:left-1/2 w-3 h-3 rounded-full -translate-x-1/2 border-2 bg-[#0a0f1a]"
                  style={{ borderColor: item.phaseColor }}
                />

                {/* Content card */}
                <div className={`ml-12 md:ml-0 md:w-1/2 ${index % 2 === 0 ? "md:pr-12" : "md:pl-12"}`}>
                  <div className="rounded-xl bg-white/[0.02] border border-white/5 p-6 hover:bg-white/[0.04] transition-all">
                    {/* Header */}
                    <div className="flex items-center gap-3 mb-4">
                      <span 
                        className="text-[10px] font-mono px-2 py-0.5 rounded"
                        style={{ backgroundColor: `${item.phaseColor}15`, color: item.phaseColor }}
                      >
                        {item.phase}
                      </span>
                      <span className="text-xs text-slate-500">{item.dateRange}</span>
                    </div>

                    <h3 className="text-lg font-medium text-white mb-2">{item.title}</h3>
                    <p className="text-sm text-slate-400 mb-4">{item.description}</p>

                    {/* Milestones */}
                    <div className="space-y-2 mb-4">
                      {item.milestones.map((milestone, i) => (
                        <div key={i} className="flex items-start gap-2">
                          <IconCheck className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                          <span className="text-xs text-slate-300">{milestone}</span>
                        </div>
                      ))}
                    </div>

                    {/* Components */}
                    <div className="flex flex-wrap gap-1.5 mb-4">
                      {item.components.map((component) => (
                        <span
                          key={component}
                          className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/5 text-slate-400 border border-white/5"
                        >
                          {component}
                        </span>
                      ))}
                    </div>

                    {/* Research insight */}
                    <div className="pt-4 border-t border-white/5">
                      <div className="flex items-start gap-2">
                        <IconBulb className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
                        <p className="text-[11px] text-slate-500 italic">{item.insights}</p>
                      </div>
                    </div>

                    {/* Figure caption */}
                    <figure className="mt-4 pt-4 border-t border-white/5">
                      <div className="h-32 rounded-lg bg-white/[0.02] border border-white/5 flex items-center justify-center">
                        <span className="text-xs text-slate-600 font-mono">[ Screenshot Placeholder ]</span>
                      </div>
                      <figcaption className="text-[10px] text-slate-600 mt-2 text-center">
                        {item.figureCaption}
                      </figcaption>
                    </figure>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ====================================================================
          DOUBLE DIAMOND METHODOLOGY SECTION
          ==================================================================== */}
      <section className="relative px-4 py-16">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-10"
          >
            <div className="flex items-center justify-center gap-2 mb-4">
              <IconDiamonds className="w-4 h-4 text-slate-500" />
              <span className="text-[11px] font-mono text-slate-500 uppercase tracking-wider">Design Methodology</span>
            </div>
            <h2 className="text-2xl md:text-3xl font-light text-white mb-3">
              Double Diamond Framework
            </h2>
            <p className="text-sm text-slate-400 max-w-xl mx-auto">
              Mapping the 4-month development journey to the Double Diamond design thinking methodology
            </p>
          </motion.div>

          {/* Double Diamond SVG */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="relative rounded-2xl bg-white/[0.02] border border-white/5 p-6 md:p-8 overflow-hidden"
          >
            <svg 
              viewBox="0 0 800 320" 
              className="w-full h-auto"
              preserveAspectRatio="xMidYMid meet"
            >
              <defs>
                <linearGradient id="designDiamond1Gradient" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="rgba(59, 130, 246, 0.3)" />
                  <stop offset="100%" stopColor="rgba(139, 92, 246, 0.3)" />
                </linearGradient>
                <linearGradient id="designDiamond2Gradient" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="rgba(139, 92, 246, 0.3)" />
                  <stop offset="100%" stopColor="rgba(16, 185, 129, 0.3)" />
                </linearGradient>
              </defs>

              {/* Grid lines */}
              {[...Array(9)].map((_, i) => (
                <line
                  key={`vline-${i}`}
                  x1={100 * (i + 1)}
                  y1="60"
                  x2={100 * (i + 1)}
                  y2="260"
                  stroke="rgba(255,255,255,0.03)"
                  strokeWidth="1"
                />
              ))}

              {/* First Diamond */}
              <motion.path
                d="M 50 160 L 200 80 L 200 240 Z"
                fill="url(#designDiamond1Gradient)"
                stroke="rgba(59, 130, 246, 0.4)"
                strokeWidth="1"
                initial={{ opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 1 }}
              />
              <motion.path
                d="M 200 80 L 350 160 L 200 240 Z"
                fill="url(#designDiamond1Gradient)"
                stroke="rgba(139, 92, 246, 0.4)"
                strokeWidth="1"
                initial={{ opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 1, delay: 0.2 }}
              />

              {/* Connecting line */}
              <motion.line
                x1="350"
                y1="160"
                x2="450"
                y2="160"
                stroke="rgba(139, 92, 246, 0.6)"
                strokeWidth="2"
                strokeDasharray="8,4"
                initial={{ pathLength: 0 }}
                whileInView={{ pathLength: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.8, delay: 0.4 }}
              />

              {/* Second Diamond */}
              <motion.path
                d="M 450 160 L 600 80 L 600 240 Z"
                fill="url(#designDiamond2Gradient)"
                stroke="rgba(139, 92, 246, 0.4)"
                strokeWidth="1"
                initial={{ opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 1, delay: 0.6 }}
              />
              <motion.path
                d="M 600 80 L 750 160 L 600 240 Z"
                fill="url(#designDiamond2Gradient)"
                stroke="rgba(16, 185, 129, 0.4)"
                strokeWidth="1"
                initial={{ opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 1, delay: 0.8 }}
              />

              {/* Phase labels */}
              <motion.text x="125" y="165" fill="rgba(59, 130, 246, 0.9)" fontSize="12" fontFamily="monospace" textAnchor="middle" initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ delay: 1 }}>
                DISCOVER
              </motion.text>
              <motion.text x="275" y="165" fill="rgba(139, 92, 246, 0.9)" fontSize="12" fontFamily="monospace" textAnchor="middle" initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ delay: 1.1 }}>
                DEFINE
              </motion.text>
              <motion.text x="525" y="165" fill="rgba(139, 92, 246, 0.9)" fontSize="12" fontFamily="monospace" textAnchor="middle" initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ delay: 1.2 }}>
                DEVELOP
              </motion.text>
              <motion.text x="675" y="165" fill="rgba(16, 185, 129, 0.9)" fontSize="12" fontFamily="monospace" textAnchor="middle" initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ delay: 1.3 }}>
                DELIVER
              </motion.text>

              {/* Month labels */}
              <motion.text x="125" y="280" fill="rgba(255,255,255,0.4)" fontSize="10" fontFamily="monospace" textAnchor="middle" initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ delay: 1.4 }}>
                Month 1
              </motion.text>
              <motion.text x="275" y="280" fill="rgba(255,255,255,0.4)" fontSize="10" fontFamily="monospace" textAnchor="middle" initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ delay: 1.5 }}>
                Month 2
              </motion.text>
              <motion.text x="525" y="280" fill="rgba(255,255,255,0.4)" fontSize="10" fontFamily="monospace" textAnchor="middle" initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ delay: 1.6 }}>
                Month 3
              </motion.text>
              <motion.text x="675" y="280" fill="rgba(255,255,255,0.4)" fontSize="10" fontFamily="monospace" textAnchor="middle" initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ delay: 1.7 }}>
                Month 4
              </motion.text>

              {/* Space labels */}
              <motion.text x="200" y="300" fill="rgba(255,255,255,0.3)" fontSize="9" fontFamily="monospace" textAnchor="middle" initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ delay: 1.8 }}>
                Problem Space
              </motion.text>
              <motion.text x="600" y="300" fill="rgba(255,255,255,0.3)" fontSize="9" fontFamily="monospace" textAnchor="middle" initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ delay: 1.9 }}>
                Solution Space
              </motion.text>

              {/* Key points */}
              {[
                { x: 50, y: 160, color: "rgba(59, 130, 246, 0.8)" },
                { x: 350, y: 160, color: "rgba(139, 92, 246, 0.8)" },
                { x: 450, y: 160, color: "rgba(139, 92, 246, 0.8)" },
                { x: 750, y: 160, color: "rgba(16, 185, 129, 0.8)" },
              ].map((point, i) => (
                <motion.circle
                  key={i}
                  cx={point.x}
                  cy={point.y}
                  r="5"
                  fill={point.color}
                  initial={{ scale: 0 }}
                  whileInView={{ scale: 1 }}
                  viewport={{ once: true }}
                  transition={{ delay: 2 + i * 0.1 }}
                />
              ))}
            </svg>

            {/* Phase descriptions */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6 pt-6 border-t border-white/5">
              {[
                { phase: "Discover", month: "Month 1", description: "Stakeholder interviews, literature review, and needs analysis", color: "#3B82F6" },
                { phase: "Define", month: "Month 2", description: "System architecture, 5-stage framework, core components", color: "#8B5CF6" },
                { phase: "Develop", month: "Month 3", description: "Multi-agent systems, HIL interfaces, iterative testing", color: "#8B5CF6" },
                { phase: "Deliver", month: "Month 4", description: "Polish, optimization, documentation, and validation", color: "#10B981" },
              ].map((item, i) => (
                <motion.div
                  key={item.phase}
                  initial={{ opacity: 0, y: 10 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: 0.1 * i }}
                  className="text-center md:text-left"
                >
                  <div className="flex items-center justify-center md:justify-start gap-2 mb-1">
                    <div className="w-2 h-2 rounded-full" style={{ backgroundColor: item.color }} />
                    <span className="text-xs font-mono text-slate-300">{item.phase}</span>
                    <span className="text-[10px] text-slate-600">({item.month})</span>
                  </div>
                  <p className="text-[10px] text-slate-500 leading-relaxed">{item.description}</p>
                </motion.div>
              ))}
            </div>
          </motion.div>

          {/* Figure caption */}
          <figure className="mt-4">
            <figcaption className="text-[10px] text-slate-600 text-center">
              Figure 5: Double Diamond methodology mapping showing the relationship between design phases and development timeline.
            </figcaption>
          </figure>
        </div>
      </section>

      {/* ====================================================================
          STAGE ARCHITECTURE GRAPHS SECTION
          ==================================================================== */}
      <section className="relative px-4 py-16">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-10"
          >
            <div className="flex items-center justify-center gap-2 mb-4">
              <IconGraph className="w-4 h-4 text-slate-500" />
              <span className="text-[11px] font-mono text-slate-500 uppercase tracking-wider">System Architecture</span>
            </div>
            <h2 className="text-2xl md:text-3xl font-light text-white mb-3">
              Stage Architecture Graphs
            </h2>
            <p className="text-sm text-slate-400 max-w-2xl mx-auto">
              Visual representation of the agent orchestration architecture at each autonomy level, 
              from simple reactive chatbot to complex human-in-the-loop multi-agent systems.
            </p>
          </motion.div>

          {/* Stage Graphs Grid */}
          <div className="space-y-8">
            {[
              {
                stage: 1,
                title: "Reactive Baseline",
                description: "Simple conversational flow with basic reasoning. No tool access, no memory persistence. Direct request-response pattern.",
                color: "#3B82F6",
                features: ["Single chatbot agent", "Basic reasoning loop", "No external tools", "Stateless interaction"],
              },
              {
                stage: 2,
                title: "Tool-Augmented Agent",
                description: "Single agent with access to Code Interpreter, Web Search, and Knowledge Graph tools. Autonomous tool selection and execution.",
                color: "#F59E0B",
                features: ["Analyst Agent with tools", "Code Interpreter (Python, visualization)", "Web Search & retrieval", "Knowledge Graph memory"],
              },
              {
                stage: 3,
                title: "HIL Single-Agent",
                description: "Human-in-the-loop single agent. Tool access requires human approval at critical decision points. Proposals presented for guidance.",
                color: "#F97316",
                features: ["Human Guidance checkpoints", "Approval before tool execution", "User can modify proposals", "Balanced autonomy + control"],
              },
              {
                stage: 4,
                title: "Autonomous Multi-Agent",
                description: "Manager orchestrates specialist agents (Analyst, Data Scientist, Business Intel). Parallel execution with group chat coordination.",
                color: "#EF4444",
                features: ["Manager Agent orchestration", "Specialist handoffs", "Parallel tool execution", "Group Chat synthesis"],
              },
              {
                stage: 5,
                title: "HIL Multi-Agent",
                description: "Full multi-agent system with human guidance at Manager and Specialist levels. Maximum transparency with checkpoint-based oversight.",
                color: "#8B5CF6",
                features: ["Multi-level HIL checkpoints", "Manager + Specialist approvals", "Full orchestration visibility", "Maximum human control"],
              },
            ].map((stage, i) => (
              <motion.div
                key={stage.stage}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
                className="rounded-xl bg-white/[0.02] border border-white/5 overflow-hidden"
              >
                {/* Stage Header */}
                <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-white/5">
                  <div className="flex items-center gap-4">
                    <div 
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-lg font-bold"
                      style={{ backgroundColor: `${stage.color}20`, color: stage.color }}
                    >
                      {stage.stage}
                    </div>
                    <div>
                      <h3 className="text-base font-medium text-white">Stage {stage.stage}: {stage.title}</h3>
                      <p className="text-xs text-slate-500 mt-0.5">{stage.description}</p>
                    </div>
                  </div>
                  <div className="hidden md:flex flex-wrap gap-1.5 max-w-xs">
                    {stage.features.map((feature) => (
                      <span
                        key={feature}
                        className="text-[9px] font-mono px-2 py-0.5 rounded bg-white/5 text-slate-500 border border-white/5"
                      >
                        {feature}
                      </span>
                    ))}
                  </div>
                </div>
                
                {/* Graph Image */}
                <div 
                  className="relative bg-white/[0.01] p-4 cursor-pointer group"
                  onClick={() => setLightboxImage({
                    src: `/agent-graphs/stage${stage.stage}_graph.svg`,
                    caption: `Stage ${stage.stage}: ${stage.title}`,
                    description: stage.description,
                  })}
                >
                  <div className="relative overflow-hidden rounded-lg border border-white/5">
                    <img
                      src={`/agent-graphs/stage${stage.stage}_graph.svg`}
                      alt={`Stage ${stage.stage} Architecture Graph`}
                      className="w-full h-auto bg-white/95 group-hover:scale-[1.02] transition-transform duration-300"
                      loading="lazy"
                    />
                    {/* Hover overlay */}
                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center gap-2">
                      <IconMaximize className="w-5 h-5 text-white" />
                      <span className="text-sm text-white font-medium">Click to expand</span>
                    </div>
                  </div>
                  
                  {/* Mobile features */}
                  <div className="md:hidden flex flex-wrap gap-1.5 mt-3">
                    {stage.features.map((feature) => (
                      <span
                        key={feature}
                        className="text-[9px] font-mono px-2 py-0.5 rounded bg-white/5 text-slate-500 border border-white/5"
                      >
                        {feature}
                      </span>
                    ))}
                  </div>
                </div>
              </motion.div>
            ))}
          </div>

          {/* Legend */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="mt-8 p-5 rounded-xl bg-white/[0.02] border border-white/5"
          >
            <h4 className="text-sm font-medium text-white mb-4 flex items-center gap-2">
              <IconBulb className="w-4 h-4 text-amber-400" />
              Graph Legend
            </h4>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { shape: "Rectangle (yellow)", meaning: "Agent nodes", color: "#fef3c7" },
                { shape: "Diamond (blue)", meaning: "Thinking/Reasoning", color: "#bfdbfe" },
                { shape: "Oval (orange)", meaning: "Human Guidance", color: "#fed7aa" },
                { shape: "Rounded (green)", meaning: "Tools & Operations", color: "#bbf7d0" },
              ].map((item) => (
                <div key={item.shape} className="flex items-center gap-2">
                  <div 
                    className="w-4 h-4 rounded border border-white/20"
                    style={{ backgroundColor: item.color }}
                  />
                  <div>
                    <div className="text-[10px] text-slate-300">{item.shape}</div>
                    <div className="text-[9px] text-slate-500">{item.meaning}</div>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Figure caption */}
          <figure className="mt-6">
            <figcaption className="text-[10px] text-slate-600 text-center">
              Figure 6: Stage architecture graphs showing the progression from simple reactive chatbot (Stage 1) 
              to complex human-in-the-loop multi-agent orchestration (Stage 5).
            </figcaption>
          </figure>
        </div>
      </section>

      {/* ====================================================================
          TECHNOLOGY EVOLUTION SECTION
          ==================================================================== */}
      <section className="relative px-4 py-16">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-10"
          >
            <div className="flex items-center justify-center gap-2 mb-4">
              <IconCode className="w-4 h-4 text-slate-500" />
              <span className="text-[11px] font-mono text-slate-500 uppercase tracking-wider">Technology Stack</span>
            </div>
            <h2 className="text-2xl md:text-3xl font-light text-white mb-3">
              Technology Evolution
            </h2>
            <p className="text-sm text-slate-400 max-w-xl mx-auto">
              Iterative technology decisions based on research requirements and development experience
            </p>
          </motion.div>

          <div className="space-y-8">
            {Object.entries(techEvolution).map(([key, category], categoryIndex) => (
              <motion.div
                key={key}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: categoryIndex * 0.1 }}
                className="rounded-xl bg-white/[0.02] border border-white/5 p-6"
              >
                <h3 className="text-lg font-medium text-white mb-6">{category.title}</h3>

                <div className="grid md:grid-cols-2 gap-6">
                  {/* Current stack */}
                  <div>
                    <div className="flex items-center gap-2 mb-4">
                      <IconCheck className="w-4 h-4 text-emerald-400" />
                      <span className="text-sm text-emerald-400 font-medium">Current Stack</span>
                    </div>
                    <div className="space-y-3">
                      {category.current.map((tech) => (
                        <div key={tech.name} className="flex items-center gap-3 p-3 rounded-lg bg-white/[0.02] border border-white/5">
                          <tech.icon className="w-5 h-5 text-slate-400" />
                          <div>
                            <div className="text-sm text-white">{tech.name}</div>
                            <div className="text-[10px] text-slate-500">{tech.description}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Discarded */}
                  <div>
                    <div className="flex items-center gap-2 mb-4">
                      <IconX className="w-4 h-4 text-slate-500" />
                      <span className="text-sm text-slate-500 font-medium">Evaluated & Replaced</span>
                    </div>
                    <div className="space-y-3">
                      {category.discarded.map((tech) => (
                        <div key={tech.name} className="flex items-start gap-3 p-3 rounded-lg bg-white/[0.01] border border-white/5 opacity-60">
                          <IconX className="w-4 h-4 text-slate-600 mt-0.5 shrink-0" />
                          <div>
                            <div className="text-sm text-slate-400 line-through">{tech.name}</div>
                            <div className="text-[10px] text-slate-600">{tech.reason}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>

          {/* Figure caption */}
          <figure className="mt-6">
            <figcaption className="text-[10px] text-slate-600 text-center">
              Figure 7: Technology stack evolution showing iterative decisions based on research requirements and developer experience.
            </figcaption>
          </figure>
        </div>
      </section>

      {/* ====================================================================
          GRAPH DATABASE (Graphiti) INTEGRATION SECTION
          ==================================================================== */}
      <section className="relative px-4 py-16">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-10"
          >
            <div className="flex items-center justify-center gap-2 mb-4">
              <IconGraph className="w-4 h-4 text-slate-500" />
              <span className="text-[11px] font-mono text-slate-500 uppercase tracking-wider">Graph Database</span>
            </div>
            <h2 className="text-2xl md:text-3xl font-light text-white mb-3">
              GraphDB Integration with Graphiti
            </h2>
            <p className="text-sm text-slate-400 max-w-2xl mx-auto">
              Persistent, queryable memory using a temporal knowledge graph (GraphRAG) to improve transparency,
              longitudinal analysis, and traceability across runs.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="rounded-xl bg-white/[0.02] border border-white/5 p-6"
            >
              <div className="flex items-start justify-between mb-3">
                <div className="p-2 rounded-lg bg-purple-500/10">
                  <IconTool className="w-5 h-5 text-purple-400" />
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-purple-500/10 text-purple-300">
                  Stage 2/3+
                </span>
              </div>
              <h3 className="text-sm font-medium text-white mb-2">MCP Tooling Layer</h3>
              <p className="text-xs text-slate-400 leading-relaxed mb-3">
                The backend integrates a Graphiti MCP client to call KG tools like <span className="font-mono">add_memory</span>,
                <span className="font-mono"> search_nodes</span>, <span className="font-mono">search_memory_facts</span>, and <span className="font-mono">get_episodes</span>.
              </p>
              <div className="space-y-2">
                {[
                  "Graphiti MCP client (streamable HTTP)",
                  "Tool schema enforcement + safe parsing",
                  "Optional enable/disable via config flag",
                ].map((x) => (
                  <div key={x} className="flex items-start gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-purple-400 mt-1.5" />
                    <span className="text-[11px] text-slate-500">{x}</span>
                  </div>
                ))}
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.05 }}
              className="rounded-xl bg-white/[0.02] border border-white/5 p-6"
            >
              <div className="flex items-start justify-between mb-3">
                <div className="p-2 rounded-lg bg-blue-500/10">
                  <IconDatabase className="w-5 h-5 text-blue-400" />
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-500/10 text-blue-300">
                  Namespace
                </span>
              </div>
              <h3 className="text-sm font-medium text-white mb-2">Session-Scoped Memory</h3>
              <p className="text-xs text-slate-400 leading-relaxed mb-3">
                All graph operations are scoped with a <span className="font-mono">group_id</span> (defaults to session scope),
                enabling clean separation between experiments and reproducible comparisons across autonomy stages.
              </p>
              <div className="space-y-2">
                {[
                  "group_id = session namespace (or explicit override)",
                  "Temporal episodes preserve analysis history",
                  "Improves auditability for research reporting",
                ].map((x) => (
                  <div key={x} className="flex items-start gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-blue-400 mt-1.5" />
                    <span className="text-[11px] text-slate-500">{x}</span>
                  </div>
                ))}
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.1 }}
              className="rounded-xl bg-white/[0.02] border border-white/5 p-6"
            >
              <div className="flex items-start justify-between mb-3">
                <div className="p-2 rounded-lg bg-emerald-500/10">
                  <IconChartBar className="w-5 h-5 text-emerald-400" />
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-300">
                  UI Viz
                </span>
              </div>
              <h3 className="text-sm font-medium text-white mb-2">Interactive Visualization</h3>
              <p className="text-xs text-slate-400 leading-relaxed mb-3">
                The frontend includes a Knowledge Graph modal that pulls nodes/edges from backend APIs
                and renders them with Neo4j NVL for interactive exploration and export.
              </p>
              <div className="space-y-2">
                {[
                  "GET /api/graph/status, /api/graph/data",
                  "POST /api/graph/clear (reset between experiments)",
                  "NVL force-layout + node detail inspection",
                ].map((x) => (
                  <div key={x} className="flex items-start gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-1.5" />
                    <span className="text-[11px] text-slate-500">{x}</span>
                  </div>
                ))}
              </div>
            </motion.div>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="mt-6 rounded-xl bg-gradient-to-b from-white/[0.03] to-transparent border border-white/5 p-6"
          >
            <div className="flex items-start gap-3">
              <IconBulb className="w-5 h-5 text-amber-400 mt-0.5 shrink-0" />
              <div>
                <h4 className="text-sm text-white mb-1">Why this matters (research validity)</h4>
                <p className="text-xs text-slate-400 leading-relaxed">
                  GraphDB-backed memory supports longitudinal qualitative research by making agent “knowledge” inspectable:
                  entities, claims, and relationships can be audited, compared across stages, and exported as evidence for the thesis narrative.
                </p>
              </div>
            </div>
          </motion.div>

          <figure className="mt-6">
            <div className="h-44 rounded-xl bg-white/[0.02] border border-white/5 flex items-center justify-center">
              <span className="text-xs text-slate-600 font-mono">[ Knowledge Graph UI / Graphiti Flow Figure Placeholder ]</span>
            </div>
            <figcaption className="text-[10px] text-slate-600 mt-2 text-center">
              Figure 8: Graphiti + Neo4j knowledge graph integration — session-scoped memory (group_id), MCP tool calls, and interactive NVL visualization in the UI.
            </figcaption>
          </figure>
        </div>
      </section>

      {/* ====================================================================
          COMPONENT SHOWCASE SECTION
          ==================================================================== */}
      <section className="relative px-4 py-16">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-10"
          >
            <div className="flex items-center justify-center gap-2 mb-4">
              <IconComponents className="w-4 h-4 text-slate-500" />
              <span className="text-[11px] font-mono text-slate-500 uppercase tracking-wider">Component Library</span>
            </div>
            <h2 className="text-2xl md:text-3xl font-light text-white mb-3">
              Key Components
            </h2>
            <p className="text-sm text-slate-400 max-w-xl mx-auto">
              Purpose-built components designed for research transparency and user control
            </p>
          </motion.div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
            {componentShowcase.map((component, i) => (
              <motion.div
                key={component.name}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.05 }}
                className="group rounded-xl bg-white/[0.02] border border-white/5 p-5 hover:bg-white/[0.04] hover:border-white/10 transition-all"
              >
                <div className="flex items-start justify-between mb-3">
                  <div 
                    className="p-2 rounded-lg"
                    style={{ backgroundColor: `${component.color}10` }}
                  >
                    <IconComponents className="w-5 h-5" style={{ color: component.color }} />
                  </div>
                  <span 
                    className="text-[10px] font-mono px-2 py-0.5 rounded"
                    style={{ backgroundColor: `${component.color}10`, color: component.color }}
                  >
                    {component.category}
                  </span>
                </div>

                <h3 className="text-sm font-medium text-white mb-1">{component.name}</h3>
                <p className="text-xs text-slate-400 mb-3 leading-relaxed">{component.description}</p>

                <div className="space-y-2 mb-3">
                  {component.features.map((feature, j) => (
                    <div key={j} className="flex items-center gap-2">
                      <div className="w-1 h-1 rounded-full" style={{ backgroundColor: component.color }} />
                      <span className="text-[10px] text-slate-500">{feature}</span>
                    </div>
                  ))}
                </div>

                <div className="pt-3 border-t border-white/5">
                  <p className="text-[10px] text-slate-600 italic">{component.designDecision}</p>
                </div>
              </motion.div>
            ))}
          </div>

          {/* Figure caption */}
          <figure className="mt-6">
            <figcaption className="text-[10px] text-slate-600 text-center">
              Figure 9: Component showcase highlighting the key UI building blocks and their design rationale.
            </figcaption>
          </figure>
        </div>
      </section>

      {/* ====================================================================
          INTERVIEW FEEDBACK SECTION
          ==================================================================== */}
      <section className="relative px-4 py-16">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-10"
          >
            <div className="flex items-center justify-center gap-2 mb-4">
              <IconQuote className="w-4 h-4 text-slate-500" />
              <span className="text-[11px] font-mono text-slate-500 uppercase tracking-wider">Phase 1 Research</span>
            </div>
            <h2 className="text-2xl md:text-3xl font-light text-white mb-3">
              Research-Informed Design
            </h2>
            <p className="text-sm text-slate-400 max-w-xl mx-auto">
              How stakeholder feedback from Phase 1 interviews shaped the design decisions
            </p>
          </motion.div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {interviewFeedback.map((item, i) => (
              <motion.div
                key={item.role}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
                className="rounded-xl bg-white/[0.02] border border-white/5 p-5 hover:bg-white/[0.04] transition-all"
              >
                <div className="flex items-center gap-3 mb-4">
                  <div 
                    className="p-2 rounded-lg"
                    style={{ backgroundColor: `${item.color}15` }}
                  >
                    <item.icon className="w-5 h-5" style={{ color: item.color }} />
                  </div>
                  <span className="text-sm font-medium text-white">{item.role}</span>
                </div>

                <div className="relative mb-4">
                  <IconQuote className="absolute -top-1 -left-1 w-6 h-6 text-white/5" />
                  <p className="text-sm text-slate-300 italic pl-4 leading-relaxed">
                    "{item.feedback}"
                  </p>
                </div>

                <div className="pt-4 border-t border-white/5">
                  <div className="flex items-start gap-2">
                    <IconArrowRight className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                    <p className="text-xs text-slate-400">{item.influence}</p>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>

          {/* Interview stats */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="mt-8 p-6 rounded-xl bg-white/[0.02] border border-white/5"
          >
            <div className="grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
              {[
                { label: "Interviews Conducted", value: "7" },
                { label: "Stakeholder Categories", value: "5" },
                { label: "Key Insights Extracted", value: "18" },
                { label: "Design Changes Made", value: "12" },
              ].map((stat, i) => (
                <div key={i}>
                  <div className="text-2xl font-light text-white">{stat.value}</div>
                  <div className="text-[10px] font-mono text-slate-500 uppercase tracking-wider">{stat.label}</div>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Figure caption */}
          <figure className="mt-6">
            <figcaption className="text-[10px] text-slate-600 text-center">
              Figure 10: Phase 1 interview feedback synthesis showing how stakeholder input influenced design decisions.
            </figcaption>
          </figure>
        </div>
      </section>

      {/* ====================================================================
          DESIGN SYSTEM DOCUMENTATION SECTION
          ==================================================================== */}
      <section className="relative px-4 py-16">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-10"
          >
            <div className="flex items-center justify-center gap-2 mb-4">
              <IconColorSwatch className="w-4 h-4 text-slate-500" />
              <span className="text-[11px] font-mono text-slate-500 uppercase tracking-wider">Visual Language</span>
            </div>
            <h2 className="text-2xl md:text-3xl font-light text-white mb-3">
              Design System
            </h2>
            <p className="text-sm text-slate-400 max-w-xl mx-auto">
              The foundational design tokens and patterns that create visual consistency
            </p>
          </motion.div>

          {/* Color Palette */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="mb-8"
          >
            <h3 className="text-lg font-medium text-white mb-4 flex items-center gap-2">
              <IconColorSwatch className="w-5 h-5 text-purple-400" />
              Color Palette
            </h3>

            {/* Stage Colors */}
            <div className="rounded-xl bg-white/[0.02] border border-white/5 p-6 mb-4">
              <h4 className="text-sm font-mono text-slate-400 uppercase tracking-wider mb-4">Stage Colors</h4>
              <div className="grid grid-cols-5 gap-4">
                {colorPalette.stages.map((color) => (
                  <div key={color.name} className="text-center">
                    <div 
                      className="w-full h-16 rounded-lg mb-2"
                      style={{ backgroundColor: color.color }}
                    />
                    <div className="text-xs text-white">{color.name}</div>
                    <div className="text-[10px] text-slate-500 font-mono">{color.color}</div>
                    <div className="text-[10px] text-slate-600">{color.usage}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Semantic Colors */}
            <div className="rounded-xl bg-white/[0.02] border border-white/5 p-6 mb-4">
              <h4 className="text-sm font-mono text-slate-400 uppercase tracking-wider mb-4">Semantic Colors</h4>
              <div className="grid grid-cols-5 gap-4">
                {colorPalette.semantic.map((color) => (
                  <div key={color.name} className="text-center">
                    <div 
                      className="w-full h-12 rounded-lg mb-2"
                      style={{ backgroundColor: color.color }}
                    />
                    <div className="text-xs text-white">{color.name}</div>
                    <div className="text-[10px] text-slate-500 font-mono">{color.color}</div>
                    <div className="text-[10px] text-slate-600">{color.usage}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Surface Colors */}
            <div className="rounded-xl bg-white/[0.02] border border-white/5 p-6">
              <h4 className="text-sm font-mono text-slate-400 uppercase tracking-wider mb-4">Surfaces & Text</h4>
              <div className="grid grid-cols-5 gap-4">
                {colorPalette.surfaces.map((color) => (
                  <div key={color.name} className="text-center">
                    <div 
                      className="w-full h-12 rounded-lg mb-2 border border-white/10"
                      style={{ backgroundColor: color.color }}
                    />
                    <div className="text-xs text-white">{color.name}</div>
                    <div className="text-[10px] text-slate-500 font-mono truncate">{color.color}</div>
                    <div className="text-[10px] text-slate-600">{color.usage}</div>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>

          {/* Typography */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="mb-8"
          >
            <h3 className="text-lg font-medium text-white mb-4 flex items-center gap-2">
              <IconTypography className="w-5 h-5 text-blue-400" />
              Typography
            </h3>

            <div className="grid md:grid-cols-2 gap-4">
              {/* Font Families */}
              <div className="rounded-xl bg-white/[0.02] border border-white/5 p-6">
                <h4 className="text-sm font-mono text-slate-400 uppercase tracking-wider mb-4">Font Families</h4>
                <div className="space-y-4">
                  {typography.families.map((font) => (
                    <div key={font.name} className="pb-4 border-b border-white/5 last:border-0 last:pb-0">
                      <div className="text-sm text-white mb-1">{font.name}</div>
                      <div className="text-[10px] text-slate-500 mb-2">{font.usage}</div>
                      <div 
                        className="text-lg text-slate-300"
                        style={{ fontFamily: font.name.includes("Mono") ? "monospace" : "Inter, sans-serif" }}
                      >
                        {font.sample}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Type Scale */}
              <div className="rounded-xl bg-white/[0.02] border border-white/5 p-6">
                <h4 className="text-sm font-mono text-slate-400 uppercase tracking-wider mb-4">Type Scale</h4>
                <div className="space-y-3">
                  {typography.scale.map((size) => (
                    <div key={size.size} className="flex items-center gap-4">
                      <span className="text-[10px] font-mono text-slate-600 w-16">{size.size}</span>
                      <span className="text-[10px] font-mono text-slate-500 w-10">{size.px}</span>
                      <span className={`text-white ${size.size}`} style={{ fontSize: size.px }}>Aa</span>
                      <span className="text-[10px] text-slate-600 flex-1">{size.usage}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>

          {/* Component Patterns */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
          >
            <h3 className="text-lg font-medium text-white mb-4 flex items-center gap-2">
              <IconLayoutGrid className="w-5 h-5 text-emerald-400" />
              Component Patterns
            </h3>

            <div className="grid md:grid-cols-3 gap-4">
              {[
                {
                  name: "Glassmorphism",
                  code: "bg-white/[0.02] border border-white/5 backdrop-blur-xl",
                  description: "Frosted glass effect for elevated surfaces",
                },
                {
                  name: "Card Hover",
                  code: "hover:bg-white/[0.04] hover:border-white/10 transition-all",
                  description: "Subtle brightness increase on interaction",
                },
                {
                  name: "Gradient Text",
                  code: "bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent",
                  description: "Multi-color gradient for emphasis text",
                },
                {
                  name: "Badge Style",
                  code: "text-[10px] font-mono px-2 py-0.5 rounded bg-color/10",
                  description: "Compact labels with color coding",
                },
                {
                  name: "Section Header",
                  code: "text-[11px] font-mono uppercase tracking-wider text-slate-500",
                  description: "Consistent section labeling",
                },
                {
                  name: "Animation Entry",
                  code: "initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}",
                  description: "Scroll-triggered reveal animation",
                },
              ].map((pattern) => (
                <div key={pattern.name} className="rounded-xl bg-white/[0.02] border border-white/5 p-4">
                  <div className="text-sm text-white mb-2">{pattern.name}</div>
                  <code className="text-[10px] text-emerald-400 font-mono block mb-2 leading-relaxed">
                    {pattern.code}
                  </code>
                  <p className="text-[10px] text-slate-500">{pattern.description}</p>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Figure caption */}
          <figure className="mt-6">
            <figcaption className="text-[10px] text-slate-600 text-center">
              Figure 11: Design system documentation showing color palette, typography scale, and component patterns.
            </figcaption>
          </figure>
        </div>
      </section>

      {/* ====================================================================
          ANIMATIONS & STATEFULNESS SECTION
          ==================================================================== */}
      <section className="relative px-4 py-16">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-10"
          >
            <div className="flex items-center justify-center gap-2 mb-4">
              <IconBrandFramerMotion className="w-4 h-4 text-slate-500" />
              <span className="text-[11px] font-mono text-slate-500 uppercase tracking-wider">Interaction Design</span>
            </div>
            <h2 className="text-2xl md:text-3xl font-light text-white mb-3">
              Animations &amp; Statefulness
            </h2>
            <p className="text-sm text-slate-400 max-w-2xl mx-auto">
              Motion is used as functional feedback (not decoration) and the app is deliberately stateful across runs
              (sessions, autonomy stages, and knowledge graph memory) to support longitudinal research and human oversight.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Motion primitives */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="rounded-xl bg-white/[0.02] border border-white/5 p-6"
            >
              <div className="flex items-start justify-between mb-3">
                <div className="p-2 rounded-lg bg-pink-500/10">
                  <IconSparkles className="w-5 h-5 text-pink-300" />
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-pink-500/10 text-pink-200">
                  Motion System
                </span>
              </div>
              <h3 className="text-sm font-medium text-white mb-2">Functional motion (orientation + feedback)</h3>
              <p className="text-xs text-slate-400 leading-relaxed mb-4">
                We animate state transitions to preserve context (e.g., collapsible panels and modals) and to communicate cause–effect
                for micro-interactions (hover, selection, focus). Where motion could distract, the UI defaults to subtle transforms and opacity changes.
              </p>
              <div className="space-y-2">
                {[
                  "Scroll reveal + section continuity (Framer Motion whileInView)",
                  "Collapsible/Modal presence with AnimatePresence (avoid abrupt cuts)",
                  "Hover affordances (card hover + dock magnification to signal interactivity)",
                  "Reduced-motion friendly: critical looping animations are gated by prefers-reduced-motion",
                ].map((x) => (
                  <div key={x} className="flex items-start gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-pink-300 mt-1.5" />
                    <span className="text-[11px] text-slate-500">{x}</span>
                  </div>
                ))}
              </div>
              <div className="mt-4 pt-4 border-t border-white/5">
                <div className="text-[10px] font-mono text-slate-600 uppercase tracking-wider mb-1">Research tie-in</div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Animated transitions can improve perception and reduce disorientation during view/state changes (Heer &amp; Robertson, 2007).
                </p>
              </div>
            </motion.div>

            {/* Perceived responsiveness */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.05 }}
              className="rounded-xl bg-white/[0.02] border border-white/5 p-6"
            >
              <div className="flex items-start justify-between mb-3">
                <div className="p-2 rounded-lg bg-emerald-500/10">
                  <IconMessageCircle className="w-5 h-5 text-emerald-300" />
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-200">
                  System Status
                </span>
              </div>
              <h3 className="text-sm font-medium text-white mb-2">Streaming, waiting, and “thinking” states</h3>
              <p className="text-xs text-slate-400 leading-relaxed mb-4">
                Agent work is inherently latent (tool calls, retrieval, multi-agent coordination). The UI uses progressive disclosure:
                streaming message reveal, thinking indicators, and expandable work threads so users can stay oriented without being overwhelmed.
              </p>
              <div className="space-y-2">
                {[
                  "ChatInterface: streaming message display + unified timeline of events",
                  "ThinkingIndicator: expandable steps to show intermediate reasoning artifacts",
                  "AgentWorkThread: parallel specialist work surfaced as structured status updates",
                  "ApprovalRequest: explicit checkpoints for human confirmation at critical decisions",
                ].map((x) => (
                  <div key={x} className="flex items-start gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-emerald-300 mt-1.5" />
                    <span className="text-[11px] text-slate-500">{x}</span>
                  </div>
                ))}
              </div>
              <div className="mt-4 pt-4 border-t border-white/5">
                <div className="text-[10px] font-mono text-slate-600 uppercase tracking-wider mb-1">Research tie-in</div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Loading/feedback presentation influences perceived performance and waiting experience (Hohenstein et al., 2016; Lee et al., 2017).
                  For AI features, feedback timing and transparency follow human-AI interaction guidance (Amershi et al., 2019).
                </p>
              </div>
            </motion.div>

            {/* Statefulness model */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.1 }}
              className="rounded-xl bg-white/[0.02] border border-white/5 p-6"
            >
              <div className="flex items-start justify-between mb-3">
                <div className="p-2 rounded-lg bg-blue-500/10">
                  <IconDatabaseIcon className="w-5 h-5 text-blue-300" />
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-500/10 text-blue-200">
                  State Model
                </span>
              </div>
              <h3 className="text-sm font-medium text-white mb-2">Deliberate statefulness (for research validity)</h3>
              <p className="text-xs text-slate-400 leading-relaxed mb-4">
                The platform is intentionally stateful so users can revisit decisions, audit agent activity, and compare outcomes across autonomy stages.
                State is layered (UI state → session state → persistent memory) to keep the interface responsive while preserving traceability.
              </p>
              <div className="space-y-2">
                {[
                  "UI state: open/closed panels, selected tabs, modal visibility (fast + reversible)",
                  "Session state: messages, tool calls, stage selection, team selection (Zustand store + WebSockets)",
                  "Persistent memory: Graphiti KG scoped by session group_id (audit + longitudinal comparison)",
                  "Export: SessionReportPdf captures a stable representation of state for stakeholders",
                ].map((x) => (
                  <div key={x} className="flex items-start gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-blue-300 mt-1.5" />
                    <span className="text-[11px] text-slate-500">{x}</span>
                  </div>
                ))}
              </div>
              <div className="mt-4 pt-4 border-t border-white/5">
                <div className="text-[10px] font-mono text-slate-600 uppercase tracking-wider mb-1">Research tie-in</div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  The autonomy-stage framing follows established automation level taxonomies (Sheridan &amp; Verplank, 1978) and HIL principles (Monarch, 2021),
                  while persistent GraphRAG memory supports traceable, inspectable context across runs (Microsoft Research, 2024).
                </p>
              </div>
            </motion.div>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="mt-6 rounded-xl bg-gradient-to-b from-white/[0.03] to-transparent border border-white/5 p-6"
          >
            <div className="flex items-start gap-3">
              <IconBulb className="w-5 h-5 text-amber-400 mt-0.5 shrink-0" />
              <div>
                <h4 className="text-sm text-white mb-1">Design guardrails</h4>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Animations are treated as part of the interaction contract: they must either clarify a change, communicate system status, or reduce cognitive burden.
                  Where users may have motion sensitivity, we prefer subtle transitions and leverage <span className="font-mono">prefers-reduced-motion</span> to avoid non-essential loops.
                </p>
              </div>
            </div>
          </motion.div>

          <figure className="mt-6">
            <figcaption className="text-[10px] text-slate-600 text-center">
              Figure 12: Animation and statefulness patterns mapped to concrete UI components (chat streaming, thinking states, HIL approvals, and persistent GraphRAG memory).
            </figcaption>
          </figure>
        </div>
      </section>

      {/* ====================================================================
          REFERENCES SECTION
          ==================================================================== */}
      <section className="relative px-4 py-16">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-10"
          >
            <div className="flex items-center justify-center gap-2 mb-4">
              <IconFileText className="w-4 h-4 text-slate-500" />
              <span className="text-[11px] font-mono text-slate-500 uppercase tracking-wider">References</span>
            </div>
            <h2 className="text-2xl md:text-3xl font-light text-white mb-3">
              Resources & References
            </h2>
            <p className="text-sm text-slate-400 max-w-xl mx-auto">
              Key repositories, research papers, and resources that informed this project
            </p>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Repositories (compact) */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="rounded-xl bg-white/[0.02] border border-white/5 p-5"
            >
              <h3 className="text-sm font-medium text-white mb-3 flex items-center gap-2">
                <IconBrandGithub className="w-4 h-4" />
                Repositories
              </h3>
              <div className="space-y-3">
                {references.repositories.map((repo) => (
                  <a
                    key={repo.name}
                    href={repo.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-slate-200 group-hover:text-purple-300 transition-colors">
                        {repo.name}
                      </span>
                      <IconArrowRight className="w-3.5 h-3.5 text-slate-700 group-hover:text-purple-300 group-hover:translate-x-0.5 transition-all" />
                    </div>
                    <p className="text-[10px] text-slate-500 leading-relaxed line-clamp-2">
                      {repo.description}
                    </p>
                  </a>
                ))}
              </div>
            </motion.div>

            {/* Research foundations (compact) */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.05 }}
              className="rounded-xl bg-white/[0.02] border border-white/5 p-5"
            >
              <h3 className="text-sm font-medium text-white mb-3 flex items-center gap-2">
                <IconFileText className="w-4 h-4" />
                Research Foundations
              </h3>
              <div className="space-y-3">
                {references.research.map((paper) => (
                  <div key={paper.title} className="rounded-lg bg-white/[0.01] border border-white/5 p-3">
                    <div className="text-xs text-slate-200 mb-0.5">{paper.title}</div>
                    <div className="text-[10px] text-slate-600 font-mono">{paper.author}</div>
                    <div className="mt-2 flex items-start gap-2">
                      <IconArrowRight className="w-3 h-3 text-emerald-400 mt-0.5 shrink-0" />
                      <span className="text-[10px] text-slate-500">{paper.relevance}</span>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>

            {/* Post-2023 AI UX/UI references */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.1 }}
              className="rounded-xl bg-white/[0.02] border border-white/5 p-5"
            >
              <h3 className="text-sm font-medium text-white mb-3 flex items-center gap-2">
                <IconPalette className="w-4 h-4" />
                AI UX/UI (2023+)
              </h3>
              <div className="space-y-3">
                {uxAiReferences.map((ref) => (
                  <a
                    key={ref.url}
                    href={ref.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block rounded-lg bg-white/[0.01] border border-white/5 p-3 hover:bg-white/[0.03] hover:border-white/10 transition-all"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs text-slate-200 leading-snug">{ref.title}</span>
                      <span className="text-[10px] font-mono text-slate-600 shrink-0">{ref.year}</span>
                    </div>
                    <p className="text-[10px] text-slate-500 mt-1 leading-relaxed">{ref.why}</p>
                  </a>
                ))}
              </div>
            </motion.div>
          </div>

          {/* Interaction & motion references (research-backed UI feedback patterns) */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="mt-6 rounded-xl bg-white/[0.02] border border-white/5 p-5"
          >
            <div className="flex items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2">
                <IconBrandFramerMotion className="w-4 h-4 text-slate-400" />
                <h3 className="text-sm font-medium text-white">Interaction, Motion &amp; State (HCI)</h3>
              </div>
              <span className="text-[10px] font-mono text-slate-600">Used in “Animations &amp; Statefulness”</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {interactionMotionReferences.map((ref) => (
                <a
                  key={ref.url}
                  href={ref.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block rounded-lg bg-white/[0.01] border border-white/5 p-3 hover:bg-white/[0.03] hover:border-white/10 transition-all"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs text-slate-200 leading-snug">{ref.title}</span>
                    <span className="text-[10px] font-mono text-slate-600 shrink-0">{ref.year}</span>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-1 leading-relaxed">{ref.why}</p>
                </a>
              ))}
            </div>
          </motion.div>

          {/* Figure caption */}
          <figure className="mt-6">
            <figcaption className="text-[10px] text-slate-600 text-center">
              Figure 13: Key references and resources that informed the technical architecture and design decisions.
            </figcaption>
          </figure>
        </div>
      </section>

      {/* ====================================================================
          UI GALLERY SECTION
          ==================================================================== */}
      <section className="relative px-4 py-16">
        <div className="max-w-7xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-10"
          >
            <div className="flex items-center justify-center gap-2 mb-4">
              <IconPhoto className="w-4 h-4 text-slate-500" />
              <span className="text-[11px] font-mono text-slate-500 uppercase tracking-wider">UI Gallery</span>
            </div>
            <h2 className="text-2xl md:text-3xl font-light text-white mb-3">
              Interface Screenshots
            </h2>
            <p className="text-sm text-slate-400 max-w-2xl mx-auto">
              A visual showcase of the attention to detail in design thinking and systems thinking — 
              click any image to expand and explore the UI components in detail.
            </p>
          </motion.div>

          {/* Category filters - visual only */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="flex flex-wrap justify-center gap-2 mb-8"
          >
            {Array.from(new Set(uiGalleryScreenshots.map(s => s.category))).map((category) => (
              <span
                key={category}
                className="text-[10px] font-mono px-3 py-1 rounded-full bg-white/[0.03] border border-white/5 text-slate-400"
              >
                {category}
              </span>
            ))}
          </motion.div>

          {/* Screenshot Grid */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {uiGalleryScreenshots.map((screenshot, i) => (
              <motion.div
                key={screenshot.src}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.03 }}
                className="group relative rounded-xl overflow-hidden bg-white/[0.02] border border-white/5 hover:border-white/20 transition-all cursor-pointer"
                onClick={() => setLightboxImage(screenshot)}
              >
                {/* Image container with aspect ratio */}
                <div className="aspect-video relative overflow-hidden">
                  <img
                    src={screenshot.src}
                    alt={screenshot.caption}
                    className="absolute inset-0 w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                    loading="lazy"
                  />
                  {/* Hover overlay */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-end p-3">
                    <div className="flex items-center gap-2">
                      <IconMaximize className="w-4 h-4 text-white" />
                      <span className="text-xs text-white font-medium">Click to expand</span>
                    </div>
                  </div>
                </div>
                {/* Caption */}
                <div className="p-3">
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <h4 className="text-xs font-medium text-white line-clamp-1">{screenshot.caption}</h4>
                    <span className="text-[9px] font-mono text-slate-600 shrink-0 px-1.5 py-0.5 rounded bg-white/5">
                      {screenshot.category}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500 line-clamp-2 leading-relaxed">
                    {screenshot.description}
                  </p>
                </div>
              </motion.div>
            ))}
          </div>

          {/* Stats */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="mt-8 flex items-center justify-center gap-6"
          >
            <div className="text-center">
              <div className="text-2xl font-light text-white">{uiGalleryScreenshots.length}</div>
              <div className="text-[10px] font-mono text-slate-500 uppercase tracking-wider">Screenshots</div>
            </div>
            <div className="w-px h-8 bg-white/10" />
            <div className="text-center">
              <div className="text-2xl font-light text-white">{Array.from(new Set(uiGalleryScreenshots.map(s => s.category))).length}</div>
              <div className="text-[10px] font-mono text-slate-500 uppercase tracking-wider">Categories</div>
            </div>
            <div className="w-px h-8 bg-white/10" />
            <div className="text-center">
              <div className="text-2xl font-light text-white">5</div>
              <div className="text-[10px] font-mono text-slate-500 uppercase tracking-wider">Autonomy Stages</div>
            </div>
          </motion.div>

          {/* Figure caption */}
          <figure className="mt-6">
            <figcaption className="text-[10px] text-slate-600 text-center">
              Figure 14: UI gallery showcasing the polished interface components across all autonomy stages.
            </figcaption>
          </figure>
        </div>
      </section>

      {/* ====================================================================
          ARCHITECTURE DIAGRAMS SECTION
          ==================================================================== */}
      <section className="relative px-4 py-16">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-10"
          >
            <div className="flex items-center justify-center gap-2 mb-4">
              <IconNetwork className="w-4 h-4 text-slate-500" />
              <span className="text-[11px] font-mono text-slate-500 uppercase tracking-wider">System Architecture</span>
            </div>
            <h2 className="text-2xl md:text-3xl font-light text-white mb-3">
              Technical Architecture Diagrams
            </h2>
            <p className="text-sm text-slate-400 max-w-2xl mx-auto">
              Comprehensive technical diagrams documenting the system architecture, data flows, 
              agent orchestration patterns, and technology stack for thesis documentation.
            </p>
          </motion.div>

          {/* Architecture Diagram Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
            {[
              {
                title: "System Overview",
                file: "01-system-overview.html",
                description: "High-level architecture showing client layer, API layer, stage execution engine, agent system, and external services integration.",
                icon: IconMaximize,
                color: "blue",
              },
              {
                title: "Backend Architecture",
                file: "02-backend-architecture.html",
                description: "Detailed backend implementation with API routes, WebSocket layer, core modules, stage implementations, and storage layers.",
                icon: IconBrandPython,
                color: "green",
              },
              {
                title: "Frontend Architecture",
                file: "03-frontend-architecture.html",
                description: "React component hierarchy, state management, routing, and UI component organization with Zustand and WebSocket hooks.",
                icon: IconBrandReact,
                color: "cyan",
              },
              {
                title: "Agent System",
                file: "04-agent-system.html",
                description: "Multi-agent orchestration pattern with manager-specialist delegation, parallel execution, and agents-as-tools architecture.",
                icon: IconRobot,
                color: "purple",
              },
              {
                title: "Data Flow",
                file: "05-data-flow.html",
                description: "Sequence diagram showing end-to-end data flow from session initialization through LLM interaction to file generation.",
                icon: IconChartBar,
                color: "amber",
              },
              {
                title: "Stage Workflows",
                file: "06-stage-workflow.html",
                description: "Detailed workflow patterns for all 5 autonomy stages from reactive single-call to conversational multi-agent.",
                icon: IconDiamonds,
                color: "pink",
              },
              {
                title: "Technology Stack",
                file: "07-technology-stack.html",
                description: "Complete technology inventory including React, FastAPI, OpenAI APIs, Neo4j, and all frameworks and libraries used.",
                icon: IconCode,
                color: "indigo",
              },
              {
                title: "Integration & Deployment",
                file: "08-integration-deployment.html",
                description: "Development environment, external service integration, build processes, and deployment architecture.",
                icon: IconApi,
                color: "orange",
              },
            ].map((diagram, idx) => {
              const Icon = diagram.icon;
              const colorClasses = {
                blue: "bg-blue-500/10 text-blue-400",
                green: "bg-green-500/10 text-green-400",
                cyan: "bg-cyan-500/10 text-cyan-400",
                purple: "bg-purple-500/10 text-purple-400",
                amber: "bg-amber-500/10 text-amber-400",
                pink: "bg-pink-500/10 text-pink-400",
                indigo: "bg-indigo-500/10 text-indigo-400",
                orange: "bg-orange-500/10 text-orange-400",
              };

              return (
                <motion.a
                  key={diagram.file}
                  href={`/architecture-diagrams/${diagram.file}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: idx * 0.05 }}
                  className="group rounded-xl bg-white/[0.02] border border-white/5 p-6 hover:bg-white/[0.04] hover:border-white/10 transition-all duration-300"
                >
                  <div className="flex items-start justify-between mb-4">
                    <div className={`p-2 rounded-lg ${colorClasses[diagram.color as keyof typeof colorClasses]}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <IconArrowRight className="w-4 h-4 text-slate-500 group-hover:text-slate-300 transition-colors" />
                  </div>
                  <h3 className="text-base font-medium text-white mb-2 group-hover:text-blue-300 transition-colors">
                    {diagram.title}
                  </h3>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {diagram.description}
                  </p>
                </motion.a>
              );
            })}
          </div>

          {/* Documentation Note */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="rounded-xl bg-white/[0.02] border border-white/5 p-6"
          >
            <div className="flex items-start gap-4">
              <div className="p-2 rounded-lg bg-slate-500/10 shrink-0">
                <IconFileText className="w-5 h-5 text-slate-400" />
              </div>
              <div>
                <h3 className="text-sm font-medium text-white mb-2">Thesis Documentation</h3>
                <p className="text-xs text-slate-400 leading-relaxed mb-4">
                  These architecture diagrams are designed for academic thesis documentation. Each diagram is rendered using 
                  <span className="font-mono text-slate-300"> Mermaid.js</span> and can be viewed in the browser or converted to 
                  high-resolution images for publication. A comprehensive README file is included in the architecture-diagrams 
                  directory with usage guidelines and recommended placement in thesis chapters.
                </p>
                <div className="flex flex-wrap gap-2">
                  <div className="text-[10px] font-mono px-2 py-1 rounded bg-white/5 text-slate-400">
                    ✓ Publication-ready
                  </div>
                  <div className="text-[10px] font-mono px-2 py-1 rounded bg-white/5 text-slate-400">
                    ✓ Technically detailed
                  </div>
                  <div className="text-[10px] font-mono px-2 py-1 rounded bg-white/5 text-slate-400">
                    ✓ Version-controlled
                  </div>
                  <div className="text-[10px] font-mono px-2 py-1 rounded bg-white/5 text-slate-400">
                    ✓ Self-contained
                  </div>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Figure caption */}
          <figure className="mt-6">
            <figcaption className="text-[10px] text-slate-600 text-center">
              Figure 15: System architecture diagrams covering all technical implementation aspects from high-level overview to deployment.
            </figcaption>
          </figure>
        </div>
      </section>

      {/* Lightbox Modal */}
      <AnimatePresence>
        {lightboxImage && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 md:p-8"
            onClick={() => setLightboxImage(null)}
          >
            {/* Backdrop */}
            <div className="absolute inset-0 bg-black/90 backdrop-blur-sm" />
            
            {/* Content */}
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className="relative max-w-6xl w-full max-h-[90vh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Close button */}
              <button
                onClick={() => setLightboxImage(null)}
                className="absolute -top-12 right-0 p-2 rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
              >
                <IconX className="w-5 h-5 text-white" />
              </button>
              
              {/* Image */}
              <div className="relative rounded-xl overflow-hidden bg-slate-900/50 border border-white/10">
                <img
                  src={lightboxImage.src}
                  alt={lightboxImage.caption}
                  className="w-full h-auto max-h-[70vh] object-contain"
                />
              </div>
              
              {/* Caption */}
              <div className="mt-4 text-center">
                <h3 className="text-lg font-medium text-white mb-1">{lightboxImage.caption}</h3>
                <p className="text-sm text-slate-400">{lightboxImage.description}</p>
              </div>
              
              {/* Navigation hint */}
              <p className="mt-4 text-center text-[10px] text-slate-600">
                Click outside or press ESC to close
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ====================================================================
          FOOTER
          ==================================================================== */}
      <footer className="relative px-4 py-12 border-t border-white/5">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            className="space-y-8"
          >
            <div className="text-center">
              <div className="flex items-center justify-center gap-2 mb-4">
                <IconEye className="w-4 h-4 text-purple-400" />
                <span className="text-sm text-slate-300">Design Documentation</span>
              </div>
              <p className="text-xs text-slate-500 max-w-xl mx-auto mb-6">
                This design system documentation is part of the research platform developed for the 
                Master's thesis on AI autonomy levels in organizational analysis.
              </p>
              <div className="flex items-center justify-center gap-4">
                <span className="text-[10px] font-mono text-slate-600">Aalto University</span>
                <span className="text-slate-700">•</span>
                <span className="text-[10px] font-mono text-slate-600">IDBM Programme</span>
                <span className="text-slate-700">•</span>
                <span className="text-[10px] font-mono text-slate-600">2024–2025</span>
              </div>
            </div>

            {/* AI-Assisted Development Disclaimer */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="pt-6 border-t border-white/5"
            >
              <div className="flex items-start gap-3 max-w-2xl mx-auto">
                <IconWand className="w-4 h-4 text-purple-400 mt-0.5 shrink-0" />
                <div>
                  <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider block mb-2">
                    AI-Assisted Development
                  </span>
                  <p className="text-[10px] text-slate-600 leading-relaxed">
                    Parts of this codebase were developed with assistance from various large language models including 
                    <span className="text-slate-400"> Claude Opus 4.5</span>, 
                    <span className="text-slate-400"> GPT-5</span>, 
                    <span className="text-slate-400"> Claude Sonnet 4.5</span>, and 
                    <span className="text-slate-400"> Composer</span>, 
                    using <span className="text-slate-400">Cursor IDE</span> and <span className="text-slate-400">VS Code</span>. 
                    All AI-generated code was reviewed, tested, and refined by the author.
                  </p>
                  <div className="flex items-center gap-3 mt-3">
                    <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-white/[0.02] border border-white/5">
                      <IconBrandOpenai className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-[9px] font-mono text-slate-500">OpenAI</span>
                    </div>
                    <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-white/[0.02] border border-white/5">
                      <IconTerminal2 className="w-3.5 h-3.5 text-purple-400" />
                      <span className="text-[9px] font-mono text-slate-500">Anthropic</span>
                    </div>
                    <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-white/[0.02] border border-white/5">
                      <IconBrandVscode className="w-3.5 h-3.5 text-blue-400" />
                      <span className="text-[9px] font-mono text-slate-500">Cursor</span>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        </div>
      </footer>
    </div>
  );
};

export default Design;

