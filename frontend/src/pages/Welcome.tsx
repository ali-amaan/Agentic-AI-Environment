import { motion, useScroll, useTransform, AnimatePresence } from "framer-motion";
import { useEffect, useState, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FloatingDock } from "../components/ui/FloatingDock";
import type { DockItem } from "../components/ui/FloatingDock";
import {
  IconHome,
  IconDatabase,
  IconBrain,
  IconArrowRight,
  IconNetwork,
  IconChartDots3,
  IconUsers,
  IconCpu,
  IconMessageCircle,
  IconTool,
  IconUsersGroup,
  IconRobot,
  IconWorld,
  IconGraph,
  IconActivity,
  IconTarget,
  IconTrendingUp,
  IconSchool,
  IconFileText,
  IconLicense,
  IconDiamonds,
  IconPalette,
} from "@tabler/icons-react";
import { useAppStore } from "../stores/appStore";
import { Button } from "../components/shared/Button";

// Stage data with research metrics
const stages = [
  {
    stage: 1 as const,
    title: "Reactive Baseline",
    shortTitle: "Baseline",
    description: "Stateless LLM with minimal context retention",
    icon: IconMessageCircle,
    color: "#3B82F6",
    metrics: { autonomy: 15, collaboration: 0, memory: 5 },
  },
  {
    stage: 2 as const,
    title: "Tool-Augmented Agent",
    shortTitle: "Single Agent",
    description: "Code interpreter and web search capabilities",
    icon: IconTool,
    color: "#F59E0B",
    metrics: { autonomy: 45, collaboration: 10, memory: 30 },
  },
  {
    stage: 3 as const,
    title: "HIL Single-Agent",
    shortTitle: "HILSA",
    description: "Human-supervised single-agent system with tools",
    icon: IconUsersGroup,
    color: "#F97316",
    metrics: { autonomy: 65, collaboration: 70, memory: 60 },
  },
  {
    stage: 4 as const,
    title: "Autonomous Multi-Agent System",
    shortTitle: "AutoMAS",
    description: "Self-directed autonomous multi-agent system",
    icon: IconRobot,
    color: "#EF4444",
    metrics: { autonomy: 90, collaboration: 85, memory: 75 },
  },
  {
    stage: 5 as const,
    title: "HIL Multi-Agent System",
    shortTitle: "HILMAS",
    description: "Human-in-the-loop multi-agent system",
    icon: IconWorld,
    color: "#8B5CF6",
    metrics: { autonomy: 95, collaboration: 95, memory: 98 },
  },
];

// Animated counter component
const AnimatedCounter = ({ value, suffix = "" }: { value: number; suffix?: string }) => {
  const [count, setCount] = useState(0);
  
  useEffect(() => {
    const duration = 2000;
    const steps = 60;
    const increment = value / steps;
    let current = 0;
    
    const timer = setInterval(() => {
      current += increment;
      if (current >= value) {
        setCount(value);
        clearInterval(timer);
      } else {
        setCount(Math.floor(current));
      }
    }, duration / steps);
    
    return () => clearInterval(timer);
  }, [value]);
  
  return <span>{count}{suffix}</span>;
};

// Research metric bar
const MetricBar = ({ label, value, color, delay = 0 }: { label: string; value: number; color: string; delay?: number }) => (
  <div className="space-y-1">
    <div className="flex justify-between text-xs">
      <span className="text-slate-400 font-mono uppercase tracking-wider">{label}</span>
      <span className="text-slate-300 font-mono">{value}%</span>
    </div>
    <div className="h-1 bg-white/5 rounded-full overflow-hidden">
      <motion.div
        className="h-full rounded-full"
        style={{ backgroundColor: color }}
        initial={{ width: 0 }}
        whileInView={{ width: `${value}%` }}
        viewport={{ once: true }}
        transition={{ duration: 1, delay, ease: "easeOut" }}
      />
    </div>
  </div>
);

// Interactive knowledge graph visualization
const KnowledgeGraphViz = () => {
  const nodes = useMemo(() => [
    { id: 0, x: 50, y: 30, label: "Core", size: 8 },
    { id: 1, x: 25, y: 50, label: "Agent", size: 5 },
    { id: 2, x: 75, y: 50, label: "Memory", size: 5 },
    { id: 3, x: 35, y: 75, label: "Tools", size: 4 },
    { id: 4, x: 65, y: 75, label: "Graph", size: 4 },
    { id: 5, x: 15, y: 70, label: "LLM", size: 3 },
    { id: 6, x: 85, y: 70, label: "RAG", size: 3 },
  ], []);

  const edges = [[0,1], [0,2], [1,3], [2,4], [1,5], [2,6], [3,4], [0,3], [0,4]];

  return (
    <div className="absolute inset-0 overflow-hidden opacity-40">
      <svg className="w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice">
        <defs>
          <radialGradient id="nodeGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(139, 92, 246, 0.4)" />
            <stop offset="100%" stopColor="rgba(139, 92, 246, 0)" />
          </radialGradient>
        </defs>
        
        {edges.map(([s, t], i) => (
          <motion.line
            key={`edge-${i}`}
            x1={nodes[s].x}
            y1={nodes[s].y}
            x2={nodes[t].x}
            y2={nodes[t].y}
            stroke="rgba(139, 92, 246, 0.2)"
            strokeWidth="0.3"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 2, delay: i * 0.1 }}
          />
        ))}
        
        {nodes.map((node, i) => (
          <motion.g key={node.id}>
            <motion.circle
              cx={node.x}
              cy={node.y}
              r={node.size * 1.5}
              fill="url(#nodeGlow)"
              initial={{ scale: 0 }}
              animate={{ scale: [1, 1.2, 1] }}
              transition={{ duration: 3, delay: i * 0.15, repeat: Infinity }}
            />
            <motion.circle
              cx={node.x}
              cy={node.y}
              r={node.size / 2}
              fill="rgba(139, 92, 246, 0.6)"
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ duration: 0.5, delay: i * 0.1 }}
            />
          </motion.g>
        ))}
      </svg>
    </div>
  );
};

// Stage selector card
const StageCard = ({ 
  stage, 
  isSelected, 
  onSelect 
}: { 
  stage: typeof stages[0]; 
  isSelected: boolean; 
  onSelect: () => void;
}) => {
  const Icon = stage.icon;
  
  return (
    <motion.div
      onClick={onSelect}
      className={`
        relative cursor-pointer rounded-xl p-4 transition-all duration-300
        ${isSelected 
          ? 'bg-white/10 border-2' 
          : 'bg-white/[0.02] border border-white/5 hover:bg-white/[0.04] hover:border-white/10'
        }
      `}
      style={{ borderColor: isSelected ? stage.color : undefined }}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.98 }}
    >
      <div className="flex items-start gap-3">
        <div 
          className="p-2 rounded-lg"
          style={{ backgroundColor: `${stage.color}15` }}
        >
          <Icon className="w-5 h-5" style={{ color: stage.color }} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono text-slate-500 uppercase">S{stage.stage}</span>
            <h3 className="text-sm font-medium text-white truncate">{stage.shortTitle}</h3>
          </div>
          <p className="text-xs text-slate-400 mt-0.5 line-clamp-1">{stage.description}</p>
        </div>
        {isSelected && (
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            className="w-2 h-2 rounded-full"
            style={{ backgroundColor: stage.color }}
          />
        )}
      </div>
    </motion.div>
  );
};

export const Welcome = () => {
  const navigate = useNavigate();
  const { stage: currentStage, setStage } = useAppStore();
  const [hoveredStage, setHoveredStage] = useState<number | null>(null);
  const { scrollY } = useScroll();
  const heroOpacity = useTransform(scrollY, [0, 400], [1, 0]);

  const selectedStage = stages.find(s => s.stage === currentStage) || stages[0];
  const displayStage = hoveredStage !== null 
    ? stages.find(s => s.stage === hoveredStage) || selectedStage 
    : selectedStage;

  const dockItems: DockItem[] = [
    { title: "Home", icon: <IconHome className="w-full h-full" />, onClick: () => navigate("/"), active: true },
    { title: "Dataset", icon: <IconDatabase className="w-full h-full" />, onClick: () => navigate("/data") },
    { title: "Analysis", icon: <IconBrain className="w-full h-full" />, onClick: () => navigate("/analysis") },
    { title: "Design", icon: <IconPalette className="w-full h-full" />, onClick: () => navigate("/design") },
  ];

  return (
    <div className="relative min-h-screen">
      {/* Subtle grid background */}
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

      {/* Hero Section */}
      <motion.section 
        style={{ opacity: heroOpacity }}
        className="relative pt-24 pb-8 px-4"
      >
        <div className="max-w-6xl mx-auto">
          {/* Header badge */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center justify-center gap-2 mb-6"
          >
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.03] border border-white/5">
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">Research Platform</span>
            </div>
          </motion.div>

          {/* Main title */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="text-center mb-8"
          >
            <h1 className="text-4xl md:text-5xl lg:text-6xl font-light text-white mb-4 tracking-tight">
              AI Workforce of the
              <span className="block font-medium bg-gradient-to-r from-blue-400 via-purple-400 to-violet-400 bg-clip-text text-transparent">
                Future
              </span>
            </h1>
            <p className="text-base md:text-lg text-slate-400 max-w-2xl mx-auto font-light leading-relaxed">
              Comparative analysis of GraphRAG-enhanced multi-agent systems
              for qualitative organizational research
            </p>
          </motion.div>

          {/* Quick stats */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="flex items-center justify-center gap-8 md:gap-12 mb-10"
          >
            {[
              { value: 5, label: "Autonomy Levels", icon: IconActivity },
              { value: 12, label: "Agent Types", icon: IconUsers },
              { value: 98, label: "Memory Retention", suffix: "%", icon: IconGraph },
            ].map((stat, i) => (
              <div key={i} className="text-center">
                <div className="flex items-center justify-center gap-1.5 mb-1">
                  <stat.icon className="w-3.5 h-3.5 text-slate-500" />
                  <span className="text-2xl md:text-3xl font-light text-white font-mono">
                    <AnimatedCounter value={stat.value} suffix={stat.suffix} />
                  </span>
                </div>
                <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider">{stat.label}</span>
              </div>
            ))}
          </motion.div>

          {/* CTA */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="flex justify-center mb-12"
          >
            <Button asChild intent="primary" size="lg" className="group">
              <Link to="/data" className="flex items-center gap-2">
                <IconDatabase className="w-4 h-4" />
                <span>Load Dataset</span>
                <IconArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </Link>
            </Button>
          </motion.div>
        </div>
      </motion.section>

      {/* Main Interactive Section */}
      <section className="relative px-4 py-12">
        <div className="max-w-6xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Stage Selector Panel */}
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              className="lg:col-span-4 space-y-3"
            >
              <div className="flex items-center gap-2 mb-4">
                <IconChartDots3 className="w-4 h-4 text-slate-500" />
                <h2 className="text-xs font-mono text-slate-400 uppercase tracking-wider">Autonomy Stages</h2>
              </div>
              
              {stages.map((stage) => (
                <div
                  key={stage.stage}
                  onMouseEnter={() => setHoveredStage(stage.stage)}
                  onMouseLeave={() => setHoveredStage(null)}
                >
                  <StageCard
                    stage={stage}
                    isSelected={stage.stage === currentStage}
                    onSelect={() => setStage(stage.stage)}
                  />
                </div>
              ))}
            </motion.div>

            {/* Detail Panel */}
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              className="lg:col-span-8"
            >
              <div className="relative rounded-2xl bg-white/[0.02] border border-white/5 overflow-hidden h-full min-h-[400px]">
                {/* Graph visualization background */}
                <KnowledgeGraphViz />
                
                {/* Content overlay */}
                <div className="relative z-10 p-6 md:p-8 h-full flex flex-col">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={displayStage.stage}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.2 }}
                      className="flex-1"
                    >
                      {/* Stage header */}
                      <div className="flex items-start justify-between mb-6">
                        <div>
                          <div className="flex items-center gap-2 mb-2">
                            <span 
                              className="text-[10px] font-mono px-2 py-0.5 rounded"
                              style={{ 
                                backgroundColor: `${displayStage.color}15`,
                                color: displayStage.color 
                              }}
                            >
                              STAGE {displayStage.stage}
                            </span>
                          </div>
                          <h3 className="text-2xl md:text-3xl font-light text-white mb-2">
                            {displayStage.title}
                          </h3>
                          <p className="text-sm text-slate-400 max-w-md">
                            {displayStage.description}
                          </p>
                        </div>
                        <div 
                          className="p-3 rounded-xl"
                          style={{ backgroundColor: `${displayStage.color}10` }}
                        >
                          <displayStage.icon 
                            className="w-8 h-8" 
                            style={{ color: displayStage.color }} 
                          />
                        </div>
                      </div>

                      {/* Metrics */}
                      <div className="space-y-4 mt-8">
                        <div className="flex items-center gap-2 mb-3">
                          <IconTarget className="w-3.5 h-3.5 text-slate-500" />
                          <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider">
                            Capability Metrics
                          </span>
                        </div>
                        <MetricBar 
                          label="Autonomy" 
                          value={displayStage.metrics.autonomy} 
                          color={displayStage.color}
                          delay={0}
                        />
                        <MetricBar 
                          label="Collaboration" 
                          value={displayStage.metrics.collaboration} 
                          color={displayStage.color}
                          delay={0.1}
                        />
                        <MetricBar 
                          label="Memory" 
                          value={displayStage.metrics.memory} 
                          color={displayStage.color}
                          delay={0.2}
                        />
                      </div>

                      {/* Action button */}
                      <div className="mt-8">
                        <Button
                          intent="ghost"
                          className="group"
                          onClick={() => {
                            setStage(displayStage.stage);
                            navigate("/data");
                          }}
                        >
                          <span>Start with Stage {displayStage.stage}</span>
                          <IconArrowRight className="w-4 h-4 ml-2 group-hover:translate-x-0.5 transition-transform" />
                        </Button>
                      </div>
                    </motion.div>
                  </AnimatePresence>
                </div>

                {/* Stage indicator dots */}
                <div className="absolute bottom-6 right-6 flex gap-1.5">
                  {stages.map((s) => (
                    <button
                      key={s.stage}
                      onClick={() => setStage(s.stage)}
                      className={`w-1.5 h-1.5 rounded-full transition-all ${
                        s.stage === displayStage.stage 
                          ? 'w-4' 
                          : 'opacity-30 hover:opacity-60'
                      }`}
                      style={{ backgroundColor: s.color }}
                    />
                  ))}
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Research Framework Section */}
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
              <span className="text-[11px] font-mono text-slate-500 uppercase tracking-wider">Research Framework</span>
            </div>
            <h2 className="text-2xl md:text-3xl font-light text-white mb-3">
              Comparative Analysis Architecture
            </h2>
            <p className="text-sm text-slate-400 max-w-xl mx-auto">
              Evaluating AI autonomy levels from baseline LLMs to GraphRAG-enhanced multi-agent systems
            </p>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {
                icon: IconCpu,
                title: "Baseline Comparison",
                description: "Benchmark traditional LLM responses against enhanced agent architectures",
                stat: "5 Stages",
                color: "#3B82F6",
              },
              {
                icon: IconGraph,
                title: "GraphRAG Integration",
                description: "Knowledge graph augmented retrieval for contextual understanding",
                stat: "98% Retention",
                color: "#8B5CF6",
              },
              {
                icon: IconTrendingUp,
                title: "Performance Metrics",
                description: "Quantitative analysis of autonomy, collaboration, and memory",
                stat: "12 Metrics",
                color: "#10B981",
              },
            ].map((item, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
                className="group rounded-xl bg-white/[0.02] border border-white/5 p-5 hover:bg-white/[0.04] hover:border-white/10 transition-all"
              >
                <div className="flex items-start justify-between mb-3">
                  <div 
                    className="p-2 rounded-lg"
                    style={{ backgroundColor: `${item.color}10` }}
                  >
                    <item.icon className="w-5 h-5" style={{ color: item.color }} />
                  </div>
                  <span 
                    className="text-[10px] font-mono px-2 py-0.5 rounded"
                    style={{ backgroundColor: `${item.color}10`, color: item.color }}
                  >
                    {item.stat}
                  </span>
                </div>
                <h3 className="text-sm font-medium text-white mb-1.5">{item.title}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">{item.description}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Double Diamond Methodology Section */}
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
              <span className="text-[11px] font-mono text-slate-500 uppercase tracking-wider">Development Methodology</span>
            </div>
            <h2 className="text-2xl md:text-3xl font-light text-white mb-3">
              Double Diamond Approach
            </h2>
            <p className="text-sm text-slate-400 max-w-xl mx-auto">
              Iterative design thinking methodology guiding the research and development process
            </p>
          </motion.div>

          {/* Double Diamond Diagram */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="relative rounded-2xl bg-white/[0.02] border border-white/5 p-6 md:p-8 overflow-hidden"
          >
            <svg 
              viewBox="0 0 800 280" 
              className="w-full h-auto"
              preserveAspectRatio="xMidYMid meet"
            >
              <defs>
                {/* Gradients for diamonds */}
                <linearGradient id="diamond1Gradient" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="rgba(59, 130, 246, 0.3)" />
                  <stop offset="100%" stopColor="rgba(139, 92, 246, 0.3)" />
                </linearGradient>
                <linearGradient id="diamond2Gradient" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="rgba(139, 92, 246, 0.3)" />
                  <stop offset="100%" stopColor="rgba(16, 185, 129, 0.3)" />
                </linearGradient>
                <linearGradient id="lineGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="rgba(59, 130, 246, 0.6)" />
                  <stop offset="50%" stopColor="rgba(139, 92, 246, 0.6)" />
                  <stop offset="100%" stopColor="rgba(16, 185, 129, 0.6)" />
                </linearGradient>
              </defs>

              {/* Background grid lines */}
              {[...Array(9)].map((_, i) => (
                <line
                  key={`vline-${i}`}
                  x1={100 * (i + 1)}
                  y1="40"
                  x2={100 * (i + 1)}
                  y2="240"
                  stroke="rgba(255,255,255,0.03)"
                  strokeWidth="1"
                />
              ))}

              {/* First Diamond - Discover & Define */}
              <motion.path
                d="M 50 140 L 200 60 L 200 220 Z"
                fill="url(#diamond1Gradient)"
                stroke="rgba(59, 130, 246, 0.4)"
                strokeWidth="1"
                initial={{ opacity: 0, pathLength: 0 }}
                whileInView={{ opacity: 1, pathLength: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 1 }}
              />
              <motion.path
                d="M 200 60 L 350 140 L 200 220 Z"
                fill="url(#diamond1Gradient)"
                stroke="rgba(139, 92, 246, 0.4)"
                strokeWidth="1"
                initial={{ opacity: 0, pathLength: 0 }}
                whileInView={{ opacity: 1, pathLength: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 1, delay: 0.2 }}
              />

              {/* Second Diamond - Develop & Deliver */}
              <motion.path
                d="M 450 140 L 600 60 L 600 220 Z"
                fill="url(#diamond2Gradient)"
                stroke="rgba(139, 92, 246, 0.4)"
                strokeWidth="1"
                initial={{ opacity: 0, pathLength: 0 }}
                whileInView={{ opacity: 1, pathLength: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 1, delay: 0.4 }}
              />
              <motion.path
                d="M 600 60 L 750 140 L 600 220 Z"
                fill="url(#diamond2Gradient)"
                stroke="rgba(16, 185, 129, 0.4)"
                strokeWidth="1"
                initial={{ opacity: 0, pathLength: 0 }}
                whileInView={{ opacity: 1, pathLength: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 1, delay: 0.6 }}
              />

              {/* Connecting line between diamonds */}
              <motion.line
                x1="350"
                y1="140"
                x2="450"
                y2="140"
                stroke="url(#lineGradient)"
                strokeWidth="2"
                strokeDasharray="8,4"
                initial={{ pathLength: 0 }}
                whileInView={{ pathLength: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.8, delay: 0.8 }}
              />

              {/* Phase labels */}
              <motion.text
                x="125"
                y="145"
                fill="rgba(59, 130, 246, 0.9)"
                fontSize="11"
                fontFamily="monospace"
                textAnchor="middle"
                initial={{ opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true }}
                transition={{ delay: 1 }}
              >
                DISCOVER
              </motion.text>
              <motion.text
                x="275"
                y="145"
                fill="rgba(139, 92, 246, 0.9)"
                fontSize="11"
                fontFamily="monospace"
                textAnchor="middle"
                initial={{ opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true }}
                transition={{ delay: 1.1 }}
              >
                DEFINE
              </motion.text>
              <motion.text
                x="525"
                y="145"
                fill="rgba(139, 92, 246, 0.9)"
                fontSize="11"
                fontFamily="monospace"
                textAnchor="middle"
                initial={{ opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true }}
                transition={{ delay: 1.2 }}
              >
                DEVELOP
              </motion.text>
              <motion.text
                x="675"
                y="145"
                fill="rgba(16, 185, 129, 0.9)"
                fontSize="11"
                fontFamily="monospace"
                textAnchor="middle"
                initial={{ opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true }}
                transition={{ delay: 1.3 }}
              >
                DELIVER
              </motion.text>

              {/* Diamond section labels */}
              <motion.text
                x="200"
                y="255"
                fill="rgba(255,255,255,0.5)"
                fontSize="10"
                fontFamily="monospace"
                textAnchor="middle"
                initial={{ opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true }}
                transition={{ delay: 1.4 }}
              >
                Problem Space
              </motion.text>
              <motion.text
                x="600"
                y="255"
                fill="rgba(255,255,255,0.5)"
                fontSize="10"
                fontFamily="monospace"
                textAnchor="middle"
                initial={{ opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true }}
                transition={{ delay: 1.5 }}
              >
                Solution Space
              </motion.text>

              {/* Key points */}
              <motion.circle
                cx="50"
                cy="140"
                r="4"
                fill="rgba(59, 130, 246, 0.8)"
                initial={{ scale: 0 }}
                whileInView={{ scale: 1 }}
                viewport={{ once: true }}
                transition={{ delay: 1.6 }}
              />
              <motion.circle
                cx="350"
                cy="140"
                r="4"
                fill="rgba(139, 92, 246, 0.8)"
                initial={{ scale: 0 }}
                whileInView={{ scale: 1 }}
                viewport={{ once: true }}
                transition={{ delay: 1.7 }}
              />
              <motion.circle
                cx="450"
                cy="140"
                r="4"
                fill="rgba(139, 92, 246, 0.8)"
                initial={{ scale: 0 }}
                whileInView={{ scale: 1 }}
                viewport={{ once: true }}
                transition={{ delay: 1.8 }}
              />
              <motion.circle
                cx="750"
                cy="140"
                r="4"
                fill="rgba(16, 185, 129, 0.8)"
                initial={{ scale: 0 }}
                whileInView={{ scale: 1 }}
                viewport={{ once: true }}
                transition={{ delay: 1.9 }}
              />

              {/* Diverge/Converge labels */}
              <motion.text
                x="125"
                y="48"
                fill="rgba(255,255,255,0.3)"
                fontSize="8"
                fontFamily="monospace"
                textAnchor="middle"
                initial={{ opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true }}
                transition={{ delay: 2 }}
              >
                Diverge
              </motion.text>
              <motion.text
                x="275"
                y="48"
                fill="rgba(255,255,255,0.3)"
                fontSize="8"
                fontFamily="monospace"
                textAnchor="middle"
                initial={{ opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true }}
                transition={{ delay: 2.1 }}
              >
                Converge
              </motion.text>
              <motion.text
                x="525"
                y="48"
                fill="rgba(255,255,255,0.3)"
                fontSize="8"
                fontFamily="monospace"
                textAnchor="middle"
                initial={{ opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true }}
                transition={{ delay: 2.2 }}
              >
                Diverge
              </motion.text>
              <motion.text
                x="675"
                y="48"
                fill="rgba(255,255,255,0.3)"
                fontSize="8"
                fontFamily="monospace"
                textAnchor="middle"
                initial={{ opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true }}
                transition={{ delay: 2.3 }}
              >
                Converge
              </motion.text>
            </svg>

            {/* Phase descriptions */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6 pt-6 border-t border-white/5">
              {[
                { 
                  phase: "Discover", 
                  description: "Research AI autonomy levels and organizational analysis needs",
                  color: "#3B82F6"
                },
                { 
                  phase: "Define", 
                  description: "Identify key research questions and system requirements",
                  color: "#8B5CF6"
                },
                { 
                  phase: "Develop", 
                  description: "Build and iterate on multi-agent architectures with GraphRAG",
                  color: "#8B5CF6"
                },
                { 
                  phase: "Deliver", 
                  description: "Validate findings through comparative analysis experiments",
                  color: "#10B981"
                },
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
                    <div 
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="text-xs font-mono text-slate-300">{item.phase}</span>
                  </div>
                  <p className="text-[10px] text-slate-500 leading-relaxed">{item.description}</p>
                </motion.div>
              ))}
            </div>
          </motion.div>

          {/* Iterative note */}
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            className="mt-4 text-center"
          >
            <p className="text-[10px] font-mono text-slate-600">
              ↻ Iterative cycles between phases enable continuous refinement of the research platform
            </p>
          </motion.div>
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="relative px-4 py-16">
        <div className="max-w-2xl mx-auto text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="rounded-2xl bg-gradient-to-b from-white/[0.03] to-transparent border border-white/5 p-8 md:p-12"
          >
            <IconDatabase className="w-10 h-10 text-purple-400 mx-auto mb-4" />
            <h2 className="text-xl md:text-2xl font-light text-white mb-3">
              Ready to Begin?
            </h2>
            <p className="text-sm text-slate-400 mb-6 max-w-md mx-auto">
              Upload your organizational dataset and start exploring the comparative analysis framework
            </p>
            <Button asChild intent="primary" size="lg" className="group">
              <Link to="/data" className="flex items-center gap-2">
                <span>Load Your Dataset</span>
                <IconArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </Link>
            </Button>
          </motion.div>
        </div>
      </section>

      {/* Research Attribution & Disclaimer */}
      <footer className="relative px-4 py-12 border-t border-white/5">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            className="space-y-8"
          >
            {/* Thesis Information */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-4">
                <div className="flex items-center gap-2 mb-3">
                  <IconSchool className="w-4 h-4 text-purple-400" />
                  <span className="text-[11px] font-mono text-slate-500 uppercase tracking-wider">Academic Research</span>
                </div>
                <h3 className="text-lg font-light text-white leading-snug">
                  Enhancing Qualitative Organizational Analysis through Integrated GraphRAG and Multi-Agent AI Systems
                </h3>
                <div className="space-y-2 text-xs text-slate-400">
                  <div className="flex items-start gap-2">
                    <span className="text-slate-500 w-20 shrink-0 font-mono">Author</span>
                    <span className="text-slate-300">Ali Amaan</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-slate-500 w-20 shrink-0 font-mono">Programme</span>
                    <span>Master's Programme in Economics & Business Administration</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-slate-500 w-20 shrink-0 font-mono">Major</span>
                    <span>International Design Business Management (IDBM)</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-slate-500 w-20 shrink-0 font-mono">Partner</span>
                    <span>Department of Management Studies, Aalto University</span>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div className="flex items-center gap-2 mb-3">
                  <IconFileText className="w-4 h-4 text-blue-400" />
                  <span className="text-[11px] font-mono text-slate-500 uppercase tracking-wider">Abstract</span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Recent advancements in both Graph Retrieval-Augmented Generation (GraphRAG) and multi-agent AI systems 
                  have created promising opportunities for qualitative organizational research. This study explores the 
                  integration of GraphRAG with multi-agent frameworks for collaborative problem-solving through approaches 
                  like "Adaptive In-conversation Team Building" and "Collaborative Multi-Agent, Multi-Reasoning-Path Prompting".
                </p>
                <div className="flex flex-wrap gap-1.5 pt-2">
                  {[
                    "GraphRAG",
                    "Multi-Agent Systems",
                    "Knowledge Graph",
                    "Qualitative Analysis",
                    "Organizational Research",
                    "Agentic AI",
                  ].map((keyword) => (
                    <span
                      key={keyword}
                      className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/5 text-slate-400 border border-white/5"
                    >
                      {keyword}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Disclaimer */}
            <div className="pt-6 border-t border-white/5">
              <div className="flex items-start gap-3">
                <IconLicense className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
                <div className="space-y-2">
                  <span className="text-[11px] font-mono text-slate-500 uppercase tracking-wider">Research Disclaimer</span>
                  <p className="text-[11px] text-slate-500 leading-relaxed max-w-3xl">
                    This platform is developed as part of academic research at Aalto University School of Business. 
                    The system is designed for experimental and educational purposes to explore the comparative capabilities 
                    of different AI autonomy levels. Results and outputs are intended for research analysis only and should 
                    not be used as the sole basis for organizational decision-making. All data processing follows ethical 
                    research guidelines. Expected completion: December 2025.
                  </p>
                </div>
              </div>
            </div>

            {/* Footer meta */}
            <div className="flex flex-col md:flex-row items-center justify-between gap-4 pt-6 border-t border-white/5">
              <div className="flex items-center gap-4">
                <span className="text-[10px] font-mono text-slate-600">
                  Aalto University School of Business
                </span>
                <span className="text-slate-700">•</span>
                <span className="text-[10px] font-mono text-slate-600">
                  IDBM Programme
                </span>
                <span className="text-slate-700">•</span>
                <span className="text-[10px] font-mono text-slate-600">
                  2024–2025
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-400/60 animate-pulse" />
                <span className="text-[10px] font-mono text-slate-600">
                  Research in Progress
                </span>
              </div>
            </div>
          </motion.div>
        </div>
      </footer>
    </div>
  );
};
