import { useState, useMemo, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  IconBrain,
  IconUser,
  IconBolt,
  IconCheck,
  IconChevronDown,
  IconMessageForward,
  IconCode,
  IconSearch,
  IconChartBar,
  IconBriefcase,
  IconPalette,
  IconFileText,
} from "@tabler/icons-react";

type ThinkingStep = {
  id: string;
  title: string;
  content: string;
  isReasoning?: boolean;  // Whether this step is model reasoning (💭)
  isDelegation?: boolean; // Whether this step is an agent delegation (🤖)
  isToolCall?: boolean;   // Whether this step is a tool call (🔧)
  isToolResult?: boolean; // Whether this step is a tool result/output (✅)
};

type Props = {
  content: string;
  isActive: boolean;
  messageId: string;
  compact?: boolean;
  agentName?: string;  // Current agent name for Stage 4 multi-agent
  agentIcon?: string;  // Agent icon emoji
  agentColor?: string; // Agent color
};

/**
 * Get the appropriate icon component for an agent based on name or icon string
 */
function getAgentIconComponent(agentName?: string, agentIcon?: string) {
  const name = (agentName || "").toLowerCase();
  const icon = agentIcon || "";
  
  // Map agent names to icons
  if (name.includes("manager") || name.includes("project") || icon === "📋") {
    return IconBriefcase;
  }
  if (name.includes("research") || name.includes("web") || icon === "🔍") {
    return IconSearch;
  }
  if (name.includes("analyst") || name.includes("data") || icon === "📊") {
    return IconChartBar;
  }
  if (name.includes("coder") || name.includes("code") || name.includes("engineer") || icon === "💻") {
    return IconCode;
  }
  if (name.includes("visual") || name.includes("design") || icon === "🎨") {
    return IconPalette;
  }
  if (name.includes("writer") || name.includes("report") || icon === "📝") {
    return IconFileText;
  }
  
  // Default to brain icon for thinking
  return IconBrain;
}

/**
 * Check if a title is a "thinking summary" marker that should be filtered out
 */
function isThinkingSummaryMarker(title: string): boolean {
  const lowerTitle = title.toLowerCase().trim();
  return (
    lowerTitle === "thinking summary:" ||
    lowerTitle === "thinking summary" ||
    lowerTitle === "thinking" ||
    lowerTitle.startsWith("thinking summary")
  );
}

/**
 * Check if a title represents a reasoning step
 */
function isReasoningStep(title: string): boolean {
  return title.includes("💭") || title.toLowerCase().includes("reasoning");
}

/**
 * Check if a title represents an agent delegation step
 */
function isDelegationStep(title: string): boolean {
  return title.includes("🤖") || title.toLowerCase().includes("delegating") || title.toLowerCase().includes("handoff");
}

/**
 * Check if a title represents a tool call step
 */
function isToolCallStep(title: string): boolean {
  return title.includes("🔧") || title.toLowerCase().includes("calling");
}

/**
 * Check if a title represents a tool result/output step
 */
function isToolResultStep(title: string): boolean {
  return title.includes("✅") || title.toLowerCase().includes("output") || title.toLowerCase().includes("result");
}

/**
 * Parse thinking content into structured steps.
 * Handles format: **Thinking summary:** **Step Title** content **Step Title** content...
 * Also handles trace-based formats: **🔧 Agent** calling: tool, **💭 Agent reasoning:**, **🔄 Handoff**
 */
function parseThinkingSteps(content: string): ThinkingStep[] {
  if (!content || !content.trim()) {
    return [];
  }

  const rawSteps: ThinkingStep[] = [];
  
  // Don't remove anything upfront - we'll filter later
  const cleanContent = content.trim();
  
  // Split by **title** patterns - look for **text** followed by content
  const stepPattern = /\*\*([^*]+)\*\*/g;
  const titles: { title: string; index: number; fullMatch: string }[] = [];
  
  let match;
  while ((match = stepPattern.exec(cleanContent)) !== null) {
    titles.push({ 
      title: match[1].trim(), 
      index: match.index,
      fullMatch: match[0]
    });
  }
  
  if (titles.length === 0) {
    // No structured steps found - treat entire content as one step
    if (cleanContent.trim()) {
      rawSteps.push({
        id: "step-0",
        title: "Processing...",
        content: cleanContent.trim(),
      });
    }
    return rawSteps;
  }
  
  // Extract content between titles
  titles.forEach((titleInfo, idx) => {
    const title = titleInfo.title;
    const startIndex = titleInfo.index;
    const endIndex = idx < titles.length - 1 ? titles[idx + 1].index : cleanContent.length;
    
    // Get content after the **title** marker
    const titleEndIndex = startIndex + titleInfo.fullMatch.length;
    const stepContent = cleanContent.slice(titleEndIndex, endIndex).trim();
    
    rawSteps.push({
      id: `step-${idx}`,
      title,
      content: stepContent,
      isReasoning: isReasoningStep(title),
      isDelegation: isDelegationStep(title),
      isToolCall: isToolCallStep(title),
      isToolResult: isToolResultStep(title),
    });
  });
  
  // Filter out "Thinking summary:" markers and empty steps
  const filteredSteps = rawSteps.filter(step => {
    // Skip thinking summary markers
    if (isThinkingSummaryMarker(step.title)) {
      return false;
    }
    // Keep steps that have a meaningful title
    return step.title.length > 0;
  });
  
  // Re-index the steps
  return filteredSteps.map((step, idx) => ({
    ...step,
    id: `step-${idx}`,
  }));
}

export const ThinkingIndicator = ({ content, isActive, messageId: _messageId, compact = false, agentName, agentIcon, agentColor }: Props) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [expandedSteps, setExpandedSteps] = useState<Set<string>>(new Set());
  const [showReasoning, setShowReasoning] = useState(true);  // Toggle for showing reasoning steps
  const contentRef = useRef<HTMLDivElement>(null);
  
  const allSteps = useMemo(() => parseThinkingSteps(content), [content]);
  
  // Filter steps based on showReasoning toggle
  const steps = useMemo(() => {
    if (showReasoning) {
      return allSteps;
    }
    // Hide reasoning steps when toggle is off
    return allSteps.filter(step => !step.isReasoning);
  }, [allSteps, showReasoning]);
  
  const latestTitle = steps.length > 0 ? steps[steps.length - 1].title : "Thinking...";
  const hasContent = content && content.trim().length > 0;
  const hasReasoningSteps = allSteps.some(step => step.isReasoning);

  // Auto-scroll expanded content when new content arrives
  useEffect(() => {
    if (isExpanded && isActive && contentRef.current) {
      contentRef.current.scrollTop = contentRef.current.scrollHeight;
    }
  }, [content, isExpanded, isActive]);

  // Toggle a specific step's expansion
  const toggleStep = (stepId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedSteps(prev => {
      const next = new Set(prev);
      if (next.has(stepId)) {
        next.delete(stepId);
      } else {
        next.add(stepId);
      }
      return next;
    });
  };

  if (compact) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="flex items-start gap-2 max-w-md"
      >
        <div className={`
          flex items-center gap-2 px-3 py-1.5 rounded-full 
          bg-violet-500/10 border border-violet-500/30
          ${isActive ? "shadow-[0_0_15px_rgba(139,92,246,0.3)]" : ""}
        `}>
          <div className="relative">
            <div className={`w-1.5 h-1.5 rounded-full ${isActive ? "bg-violet-400" : "bg-slate-500"}`} />
            {isActive && (
              <div className="absolute inset-0 w-1.5 h-1.5 rounded-full bg-violet-400 animate-ping" />
            )}
          </div>
          <span className="text-xs text-violet-300">
            {latestTitle}
            {isActive && <span className="animate-pulse ml-0.5">...</span>}
          </span>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-xl w-full"
    >
      {/* Header */}
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full text-left group"
      >
        <div className={`
          flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-200
          border backdrop-blur-sm
          ${isActive 
            ? "border-violet-500/30 bg-violet-500/5" 
            : "border-slate-700/40 bg-slate-800/30"
          }
          hover:bg-slate-800/50
        `}>
          {/* Agent Avatar */}
          {(() => {
            const AgentIconComponent = getAgentIconComponent(agentName, agentIcon);
            return (
              <div 
                className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                  isActive ? "ring-2 ring-violet-500/30" : ""
                }`}
                style={{ backgroundColor: agentColor ? `${agentColor}20` : "rgba(139,92,246,0.15)" }}
              >
                <AgentIconComponent 
                  className="w-4 h-4" 
                  style={{ color: agentColor || "#A78BFA" }}
                />
              </div>
            );
          })()}
          
          {/* Title and info */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              {agentName && (
                <span 
                  className="text-sm font-medium"
                  style={{ color: agentColor || "#A78BFA" }}
                >
                  {agentName}
                </span>
              )}
              {!agentName && (
                <span className="text-sm font-medium text-violet-400">
                  {isActive ? "Thinking" : "Thought"}
                </span>
              )}
              {/* Status badge */}
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
                isActive 
                  ? "bg-violet-500/15 text-violet-400" 
                  : "bg-slate-700/50 text-slate-400"
              }`}>
                {steps.length} step{steps.length !== 1 ? "s" : ""}
              </span>
            </div>
            {/* Latest step preview */}
            <span className="text-[11px] text-slate-500 block">
              {latestTitle}
              {isActive && <span className="animate-pulse">...</span>}
            </span>
          </div>
          
          {/* Show reasoning toggle */}
          {hasReasoningSteps && (
            <div
              role="button"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation();
                setShowReasoning(!showReasoning);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.stopPropagation();
                  setShowReasoning(!showReasoning);
                }
              }}
              className={`
                p-1.5 rounded-lg transition-all cursor-pointer
                ${showReasoning 
                  ? "bg-violet-500/20 text-violet-400" 
                  : "bg-slate-700/30 text-slate-500 hover:text-slate-400"
                }
              `}
              title={showReasoning ? "Hide reasoning" : "Show reasoning"}
            >
              <IconBrain className="w-3.5 h-3.5" />
            </div>
          )}
          
          {/* Chevron */}
          <motion.div
            animate={{ rotate: isExpanded ? 180 : 0 }}
            transition={{ duration: 0.15 }}
          >
            <IconChevronDown className="w-4 h-4 text-slate-500" />
          </motion.div>
        </div>
      </button>

      {/* Expanded content */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="overflow-hidden"
          >
            <div 
              ref={contentRef}
              className="mt-2 rounded-xl border border-slate-700/30 bg-slate-800/20 max-h-72 overflow-y-auto"
            >
              {/* Show all steps */}
              {steps.length > 0 ? (
                <div className="divide-y divide-slate-700/20">
                  {steps.map((step, idx) => {
                    const isStepExpanded = expandedSteps.has(step.id);
                    const isLastStep = idx === steps.length - 1;
                    
                    // Get step icon component
                    const StepIcon = step.isDelegation ? IconMessageForward : 
                                    step.isToolCall ? IconBolt : 
                                    step.isToolResult ? IconCheck : 
                                    step.isReasoning ? IconBrain : IconUser;
                    
                    return (
                      <div key={step.id}>
                        <button
                          onClick={(e) => toggleStep(step.id, e)}
                          className="w-full text-left flex items-start gap-2.5 px-3 py-2.5 hover:bg-slate-700/20 transition-colors"
                        >
                          {/* Step icon */}
                          <StepIcon className={`w-3.5 h-3.5 flex-shrink-0 mt-0.5 ${
                            step.isDelegation ? "text-amber-400" :
                            step.isToolCall ? "text-emerald-400" :
                            step.isToolResult ? "text-blue-400" :
                            step.isReasoning ? "text-violet-400" :
                            isLastStep && isActive ? "text-slate-400" : "text-slate-500"
                          }`} />
                          
                          {/* Step content */}
                          <div className="flex-1 min-w-0">
                            <p className={`text-xs font-medium ${
                              step.isDelegation ? "text-amber-300" :
                              step.isToolCall ? "text-emerald-300" :
                              step.isToolResult ? "text-blue-300" :
                              step.isReasoning ? "text-violet-300" :
                              isLastStep && isActive ? "text-slate-200" : "text-slate-400"
                            }`}>
                              {step.title}
                            </p>
                            
                            {/* Preview of content when collapsed */}
                            {!isStepExpanded && step.content && (
                              <p className="text-[11px] text-slate-500 mt-0.5 whitespace-pre-wrap">
                                {step.content}
                              </p>
                            )}
                            
                            {/* Expanded step content */}
                            <AnimatePresence>
                              {isStepExpanded && step.content && (
                                <motion.div
                                  initial={{ height: 0, opacity: 0 }}
                                  animate={{ height: "auto", opacity: 1 }}
                                  exit={{ height: 0, opacity: 0 }}
                                  transition={{ duration: 0.1 }}
                                  className="overflow-hidden"
                                >
                                  <p className="text-xs text-slate-400 leading-relaxed whitespace-pre-wrap mt-2 p-2 rounded-lg bg-slate-900/50 border border-slate-700/30">
                                    {step.content}
                                  </p>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                          
                          {/* Expand indicator */}
                          {step.content && (
                            <IconChevronDown className={`w-3.5 h-3.5 text-slate-600 flex-shrink-0 mt-0.5 transition-transform ${isStepExpanded ? "rotate-180" : ""}`} />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : hasContent ? (
                /* Show raw content if parsing failed */
                <div className="p-3">
                  <p className="text-xs text-slate-400 leading-relaxed whitespace-pre-wrap">
                    {content}
                    {isActive && <span className="text-violet-400 animate-pulse">▊</span>}
                  </p>
                </div>
              ) : (
                /* No content yet */
                <div className="p-3">
                  <p className="text-xs text-slate-500">Waiting...</p>
                </div>
              )}
              
              {/* Active thinking indicator at bottom */}
              {isActive && steps.length > 0 && (
                <div className="flex items-center gap-2 px-3 py-2 border-t border-slate-700/20 bg-violet-500/5">
                  <span className="flex gap-0.5">
                    <span className="w-1 h-1 rounded-full bg-violet-400 animate-bounce" style={{ animationDelay: "0ms" }} />
                    <span className="w-1 h-1 rounded-full bg-violet-400 animate-bounce" style={{ animationDelay: "100ms" }} />
                    <span className="w-1 h-1 rounded-full bg-violet-400 animate-bounce" style={{ animationDelay: "200ms" }} />
                  </span>
                  <span className="text-[11px] text-violet-400">Processing...</span>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};
