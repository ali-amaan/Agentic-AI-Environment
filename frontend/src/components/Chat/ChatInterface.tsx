import { useMemo, useState, useRef, useEffect, useCallback } from "react";
import { nanoid } from "nanoid";
import { motion, AnimatePresence } from "motion/react";
import { useAppStore } from "../../stores/appStore";
import { useShallow } from "zustand/shallow";
import { MessageBubble } from "./MessageBubble";
import { ThinkingIndicator } from "./ThinkingIndicator";
import { ApprovalCard } from "./ApprovalCard";
import { HandoffCard } from "./HandoffCard";
import { AgentWorkThread } from "./AgentWorkThread";
import { SuggestedTasks } from "./SuggestedTasks";
import { StageInfoModal, getStageQuickInfo } from "./StageInfoModal";
import { MountDatasetModal } from "../DataStore/MountDatasetModal";
import { TelemetryModal } from "./TelemetryModal";
import type { WSMessage, ChatMessage } from "../../types";
import type { ApprovalRequest, ThinkingState, ThinkingHistoryItem, AgentDelegationItem, AgentWorkThread as AgentWorkThreadType } from "../../stores/appStore";
import {
  IconDatabase,
  IconInfoCircle,
  IconActivity,
  IconWifi,
  IconWifiOff,
  IconAlertTriangle,
  IconCheck,
  IconLoader2,
  IconSparkles,
  IconArrowUp,
  IconChartBar,
  IconBolt,
} from "@tabler/icons-react";
import { HoverCard, TelemetryHoverContent, HoverStatRow } from "../ui/HoverCard";
import type { ReasoningEffort, MaxTurnsPreset } from "../../stores/appStore";
import { calculateProductivity, formatProductivityDuration } from "../../utils/productivity";

type Props = {
  send: (msg: WSMessage) => void;
  onFirstTask?: (task: string) => void;
};

type TimelineItem = 
  | { type: "message"; data: ChatMessage; timestamp: number }
  | { type: "thinking"; data: ThinkingState; timestamp: number }
  | { type: "thinking_history"; data: ThinkingHistoryItem; timestamp: number }
  | { type: "approval"; data: ApprovalRequest; timestamp: number }
  | { type: "delegation"; data: AgentDelegationItem; timestamp: number }
  | { type: "work_thread"; data: AgentWorkThreadType; timestamp: number };

export const ChatInterface = ({ send, onFirstTask }: Props) => {
  const { messages, approvals, stage, reasoningEffort, maxTurns, groupId, suggestedTasks, suggestionsLoading, addMessage, setReasoningEffort, setMaxTurns } = useAppStore(
    useShallow((s) => ({
      messages: s.messages,
      approvals: s.approvals,
      stage: s.stage,
      reasoningEffort: s.reasoningEffort,
      maxTurns: s.maxTurns,
      groupId: s.groupId,
      suggestedTasks: s.suggestedTasks,
      suggestionsLoading: s.suggestionsLoading,
      addMessage: s.addMessage,
      setReasoningEffort: s.setReasoningEffort,
      setMaxTurns: s.setMaxTurns,
    })),
  );
  const setStageStatus = useAppStore((s) => s.setStageStatus);
  const wsStatus = useAppStore((s) => s.wsStatus);
  const wsLastError = useAppStore((s) => s.wsLastError);
  const wsLastMessageAt = useAppStore((s) => s.wsLastMessageAt);
  const stageStatus = useAppStore((s) => s.stageStatus);
  const statuses = useAppStore((s) => s.statuses);
  const thinking = useAppStore((s) => s.thinking);
  const thinkingHistory = useAppStore((s) => s.thinkingHistory);
  const agentDelegations = useAppStore((s) => s.agentDelegations);
  const agentWorkThreads = useAppStore((s) => s.agentWorkThreads);
  const currentAgentName = useAppStore((s) => s.currentAgentName);
  const currentAgentIcon = useAppStore((s) => s.currentAgentIcon);
  const currentAgentColor = useAppStore((s) => s.currentAgentColor);
  const activeDatasetName = useAppStore((s) => s.activeDatasetName);
  const telemetry = useAppStore((s) => s.telemetry);

  // Calculate productivity metrics from telemetry
  const productivity = useMemo(() => {
    return calculateProductivity(telemetry.stageRuns);
  }, [telemetry.stageRuns]);

  const [task, setTask] = useState("");
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [isNearBottom, setIsNearBottom] = useState(true);
  const [userHasScrolled, setUserHasScrolled] = useState(false);
  const [elapsedTime, setElapsedTime] = useState(0);
  const startTimeRef = useRef<number | null>(null);
  const [showStageInfoModal, setShowStageInfoModal] = useState(false);
  const [showMountDatasetModal, setShowMountDatasetModal] = useState(false);
  const [showTelemetryModal, setShowTelemetryModal] = useState(false);
  const [showInfoTooltip, setShowInfoTooltip] = useState(false);
  const [placeholderIndex, setPlaceholderIndex] = useState(0);
  const [isFocused, setIsFocused] = useState(false);
  const [showReasoningMenu, setShowReasoningMenu] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const reasoningMenuRef = useRef<HTMLDivElement>(null);
  const hasCalledFirstTaskRef = useRef(false);

  // Close reasoning menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (reasoningMenuRef.current && !reasoningMenuRef.current.contains(e.target as Node)) {
        setShowReasoningMenu(false);
      }
    };
    if (showReasoningMenu) {
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [showReasoningMenu]);

  // Reasoning effort options config
  const reasoningOptions: { value: ReasoningEffort; label: string; icon: string; color: string; description: string }[] = [
    { value: "low", label: "Quick", icon: "⚡", color: "#22C55E", description: "Fast, concise responses" },
    { value: "medium", label: "Balanced", icon: "⚖️", color: "#F59E0B", description: "Good balance of speed & depth" },
    { value: "high", label: "Deep", icon: "🧠", color: "#8B5CF6", description: "Thorough, detailed analysis" },
  ];

  const currentReasoningOption = reasoningOptions.find(o => o.value === reasoningEffort) || reasoningOptions[1];

  // Max turns options config (for multi-agent stages)
  const maxTurnsOptions: { value: MaxTurnsPreset; label: string; description: string }[] = [
    { value: 10, label: "10", description: "Quick exploration" },
    { value: 25, label: "25", description: "Standard analysis" },
    { value: 50, label: "50", description: "Deep investigation" },
    { value: 100, label: "100", description: "Exhaustive research" },
  ];

  const currentMaxTurnsOption = maxTurnsOptions.find(o => o.value === maxTurns) || maxTurnsOptions[1];

  // Helper function to format duration (ms to human readable)
  const formatDuration = (ms: number): string => {
    const seconds = Math.floor(ms / 1000);
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ${seconds % 60}s`;
    const hours = Math.floor(minutes / 60);
    return `${hours}h ${minutes % 60}m`;
  };

  // Helper function to format time ago
  const formatTimeAgo = (timestamp: number): string => {
    const seconds = Math.floor((Date.now() - timestamp) / 1000);
    if (seconds < 5) return "just now";
    if (seconds < 60) return `${seconds}s ago`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    return `${hours}h ago`;
  };

  // Rotating placeholder suggestions
  const placeholderSuggestions = [
    "Summarize key findings from this dataset...",
    "Find patterns and anomalies in the data...",
    "Generate insights about customer behavior...",
    "Analyze trends over time...",
    "Compare metrics across segments...",
    "What are the main takeaways?",
  ];

  // Rotate placeholder text
  useEffect(() => {
    if (task || isFocused) return; // Don't rotate if typing or focused
    const interval = setInterval(() => {
      setPlaceholderIndex((prev) => (prev + 1) % placeholderSuggestions.length);
    }, 3500);
    return () => clearInterval(interval);
  }, [task, isFocused, placeholderSuggestions.length]);

  // Elapsed time tracker when stage is running
  useEffect(() => {
    if (stageStatus === "running") {
      if (!startTimeRef.current) {
        startTimeRef.current = Date.now();
      }
      const interval = setInterval(() => {
        if (startTimeRef.current) {
          setElapsedTime(Math.floor((Date.now() - startTimeRef.current) / 1000));
        }
      }, 1000);
      return () => clearInterval(interval);
    } else {
      if (stageStatus === "complete" || stageStatus === "error") {
        // Keep the final time displayed
      } else {
        startTimeRef.current = null;
        setElapsedTime(0);
      }
    }
  }, [stageStatus]);

  // Reset timer when stage changes
  useEffect(() => {
    startTimeRef.current = null;
    setElapsedTime(0);
  }, [stage]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
  };

  // Scroll to bottom using scrollTop for reliability
  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    const container = scrollContainerRef.current;
    if (!container) return;
    
    if (behavior === "smooth") {
      container.scrollTo({
        top: container.scrollHeight,
        behavior: "smooth"
      });
    } else {
      container.scrollTop = container.scrollHeight;
    }
  }, []);

  // Check if user is near bottom of scroll
  const checkIfNearBottom = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container) return true;
    const { scrollTop, scrollHeight, clientHeight } = container;
    const threshold = 150;
    return scrollHeight - scrollTop - clientHeight < threshold;
  }, []);

  const handleScroll = useCallback(() => {
    const nearBottom = checkIfNearBottom();
    setIsNearBottom(nearBottom);
    if (!nearBottom) {
      setUserHasScrolled(true);
    }
  }, [checkIfNearBottom]);

  // Auto-scroll when new content arrives
  useEffect(() => {
    // Always scroll if user hasn't manually scrolled up, or if near bottom
    if (!userHasScrolled || isNearBottom) {
      // Use requestAnimationFrame to ensure DOM has updated
      requestAnimationFrame(() => {
        scrollToBottom(userHasScrolled ? "smooth" : "instant");
      });
    }
  }, [messages.length, thinking?.content, thinking?.id, approvals.length, scrollToBottom, userHasScrolled, isNearBottom]);

  // Reset userHasScrolled when reaching bottom
  useEffect(() => {
    if (isNearBottom) {
      setUserHasScrolled(false);
    }
  }, [isNearBottom]);

  // Create unified timeline
  const timeline = useMemo((): TimelineItem[] => {
    const items: TimelineItem[] = [];
    
    // Add messages
    messages.forEach(msg => {
      items.push({ type: "message", data: msg, timestamp: msg.timestamp });
    });
    
    // Add thinking history (completed thinking sessions)
    thinkingHistory.forEach(th => {
      if (th.content) {
        items.push({ type: "thinking_history", data: th, timestamp: th.timestamp });
      }
    });
    
    // Add current thinking (if exists and has content)
    if (thinking && thinking.content) {
      items.push({ type: "thinking", data: thinking, timestamp: thinking.timestamp });
    }
    
    // Add agent delegations (Stage 4 agents-as-tools) - legacy, kept for backward compatibility
    agentDelegations.forEach(delegation => {
      items.push({ type: "delegation", data: delegation, timestamp: delegation.timestamp });
    });
    
    // Add agent work threads (Stage 4 new UI)
    agentWorkThreads.forEach(thread => {
      items.push({ type: "work_thread", data: thread, timestamp: thread.timestamp });
    });
    
    // Add approvals
    approvals.forEach(approval => {
      items.push({ type: "approval", data: approval, timestamp: Date.now() });
    });
    
    // Sort by timestamp - thinking types, work threads and delegations appear before messages with same/similar timestamp
    items.sort((a, b) => {
      // If timestamps are equal or very close (within 100ms), put thinking/delegations/work_threads first
      if (Math.abs(a.timestamp - b.timestamp) < 100) {
        const aIsThinking = a.type === "thinking" || a.type === "thinking_history" || a.type === "delegation" || a.type === "work_thread";
        const bIsThinking = b.type === "thinking" || b.type === "thinking_history" || b.type === "delegation" || b.type === "work_thread";
        if (aIsThinking && !bIsThinking) return -1;
        if (bIsThinking && !aIsThinking) return 1;
      }
      return a.timestamp - b.timestamp;
    });
    
    return items;
  }, [messages, thinking, thinkingHistory, agentDelegations, agentWorkThreads, approvals]);

  const startStage = () => {
    // Don't clear thinking - retain as chat history
    // Don't clear delegations - they should persist across runs for Stage 4
    // Build the start_stage message with optional parameters
    const message: WSMessage = { type: "start_stage", stage, task };
    // Include reasoning_effort for all stages
    (message as { reasoning_effort?: string }).reasoning_effort = reasoningEffort;
    // Include max_turns for multi-agent stages (stage 4, 5) - per-run value
    if (stage >= 4) {
      (message as { max_turns?: number }).max_turns = maxTurns;
    }
    // Include group_id if explicitly set (otherwise backend defaults to session_id)
    if (groupId) {
      (message as { group_id?: string }).group_id = groupId;
    }
    
    // Invoke onFirstTask callback for the first non-empty task
    if (!hasCalledFirstTaskRef.current && task.trim() && onFirstTask) {
      hasCalledFirstTaskRef.current = true;
      onFirstTask(task.trim());
    }
    
    send(message);
    setStageStatus("running");
    addMessage({ id: nanoid(), sender: "user", content: `${task}`, timestamp: Date.now() });
    // Reset scroll state when starting new stage
    setUserHasScrolled(false);
  };

  const thinkingAgents = useMemo(
    () => Object.values(statuses).filter((s) => s.status === "thinking"),
    [statuses],
  );

  const wsLabel =
    wsStatus === "open"
      ? "Live"
      : wsStatus === "connecting"
        ? "Connecting"
        : wsStatus === "reconnecting"
          ? "Reconnecting"
          : wsStatus === "error"
            ? "Error"
            : "Disconnected";

  // Stage colors and info
  const stageColorMap: Record<number, string> = {
    1: "#3B82F6", 2: "#F59E0B", 3: "#F97316", 4: "#EF4444", 5: "#8B5CF6",
  };
  const stageColor = stageColorMap[stage];
  const stageQuickInfo = getStageQuickInfo(stage);

  const pendingApprovals = approvals.filter(a => a.status === "pending").length;
  const messageCount = messages.length;

  // Status icon and color
  const getStatusInfo = () => {
    if (stageStatus === "running") {
      return { icon: <IconLoader2 className="w-3 h-3 animate-spin" />, color: "#FBBF24", text: "Processing" };
    }
    if (stageStatus === "complete") {
      return { icon: <IconCheck className="w-3 h-3" />, color: "#34D399", text: "Complete" };
    }
    if (stageStatus === "error") {
      return { icon: <IconAlertTriangle className="w-3 h-3" />, color: "#F87171", text: "Error" };
    }
    return { icon: <IconSparkles className="w-3 h-3" />, color: "#94A3B8", text: "Ready" };
  };
  const statusInfo = getStatusInfo();

  return (
    <div className="flex flex-col h-full min-h-0 relative">
      {/* Rich Status Bar */}
      <div className="flex-shrink-0 mb-2 relative z-20">
        <div className="rounded-md border border-slate-700/50 bg-slate-800/40 backdrop-blur-sm">
          <div className="px-2.5 py-1 flex items-center justify-between gap-3">
            {/* Left Section - Stage Identity & Info */}
            <div className="flex items-center gap-2">
              {/* Stage Badge with Info Button */}
              <div className="relative flex items-center">
                <div 
                  className="flex items-center gap-1.5 pl-2 pr-1 py-0.5 rounded-md border transition-all"
                  style={{ 
                    backgroundColor: `${stageColor}12`,
                    borderColor: `${stageColor}35`,
                  }}
                >
                  {/* Stage number */}
                  <div className="flex items-center gap-1">
                    <span 
                      className="text-xs font-bold"
                      style={{ color: stageColor }}
                    >
                      {stage}
                    </span>
                    <span className="text-[8px] font-semibold uppercase tracking-wide text-slate-400">
                      {stageQuickInfo.name.split(' ')[0]}
                    </span>
                  </div>

                  {/* Info button with tooltip */}
                  <div className="relative">
                    <button
                      onMouseEnter={() => setShowInfoTooltip(true)}
                      onMouseLeave={() => setShowInfoTooltip(false)}
                      onClick={() => setShowStageInfoModal(true)}
                      className="p-0.5 rounded hover:bg-white/10 transition-colors"
                      style={{ color: stageColor }}
                    >
                      <IconInfoCircle className="w-3 h-3" />
                    </button>

                  </div>
                </div>

                {/* Hover Tooltip - positioned outside the overflow container */}
                <AnimatePresence>
                  {showInfoTooltip && (
                    <motion.div
                      initial={{ opacity: 0, y: 5, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 5, scale: 0.95 }}
                      transition={{ duration: 0.15 }}
                      className="absolute top-full left-0 mt-2 w-52 z-[9999]"
                    >
                      <div 
                        className="p-3 rounded-lg border shadow-2xl relative"
                        style={{ 
                          backgroundColor: "#1e293b",
                          borderColor: `${stageColor}40`,
                        }}
                      >
                        {/* Arrow */}
                        <div 
                          className="absolute -top-1.5 left-6 w-3 h-3 rotate-45 border-l border-t"
                          style={{ 
                            backgroundColor: "#1e293b",
                            borderColor: `${stageColor}40`,
                          }}
                        />
                        <p className="text-[10px] font-medium mb-2" style={{ color: stageColor }}>
                          {stageQuickInfo.tagline}
                        </p>
                        <div className="space-y-1">
                          {stageQuickInfo.features.slice(0, 3).map((f, i) => (
                            <div key={i} className="flex items-center gap-1.5 text-[9px] text-slate-400">
                              <span className="w-1 h-1 rounded-full flex-shrink-0" style={{ backgroundColor: stageColor }} />
                              {f}
                            </div>
                          ))}
                        </div>
                        <p className="text-[9px] text-slate-500 mt-2 pt-2 border-t border-slate-700">
                          Click for full details →
                        </p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Divider */}
              <div className="w-px h-4 bg-slate-700/50" />

              {/* Status indicator */}
              <div 
                className="flex items-center gap-1 px-1.5 py-0.5 rounded"
                style={{ backgroundColor: `${statusInfo.color}15` }}
              >
                <span style={{ color: statusInfo.color }}>{statusInfo.icon}</span>
                <span className="text-[9px] font-medium" style={{ color: statusInfo.color }}>
                  {statusInfo.text}
                </span>
                {(stageStatus === "running" || elapsedTime > 0) && (
                  <span className="text-[9px] font-mono text-slate-400 ml-0.5">
                    {formatTime(elapsedTime)}
                  </span>
                )}
              </div>

              
            </div>

            {/* Right Section - Stats & Connection with Hover Cards */}
            <div className="flex items-center gap-2">
              {/* Session Telemetry - hover for quick stats, click for full modal */}
              <HoverCard
                trigger={
                  <button
                    onClick={() => setShowTelemetryModal(true)}
                    className="flex items-center gap-1.5 text-slate-500 hover:text-slate-400 transition-colors px-1.5 py-0.5 rounded hover:bg-white/5 cursor-pointer"
                  >
                    <div className="flex items-center gap-1">
                      <IconChartBar className="w-2.5 h-2.5" />
                      <span className="text-[9px] font-medium">{messageCount}</span>
                    </div>
                    {/* Show time saved badge when there's productivity data */}
                    {productivity.timeSavedMs > 1000 && (
                      <div className="flex items-center gap-0.5 px-1 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20">
                        <IconBolt className="w-2 h-2 text-emerald-400" />
                        <span className="text-[8px] font-medium text-emerald-400">
                          {formatProductivityDuration(productivity.timeSavedMs)}
                        </span>
                      </div>
                    )}
                  </button>
                }
                align="right"
                side="bottom"
              >
                <TelemetryHoverContent title="Session Telemetry" onOpenDetails={() => setShowTelemetryModal(true)}>
                  <HoverStatRow label="Messages" value={messageCount} />
                  <HoverStatRow label="Stage runs" value={telemetry.stageRuns.length} />
                  <HoverStatRow label="Tool calls" value={telemetry.totalToolCalls} />
                  <HoverStatRow label="API calls" value={telemetry.totalApiCalls} />
                  {telemetry.totalErrors > 0 && (
                    <HoverStatRow label="Errors" value={telemetry.totalErrors} valueColor="text-rose-400" />
                  )}
                  <div className="pt-1.5 mt-1.5 border-t border-white/5">
                    <HoverStatRow 
                      label="Session duration" 
                      value={formatDuration(Date.now() - telemetry.sessionStartedAt)} 
                      valueColor="text-slate-300"
                    />
                  </div>
                  {/* Productivity stats - only show if there are stage runs */}
                  {productivity.aiTimeMs > 0 && (
                    <div className="pt-1.5 mt-1.5 border-t border-white/5 space-y-1">
                      <div className="flex items-center gap-1 mb-1">
                        <IconBolt className="w-3 h-3 text-emerald-400" />
                        <span className="text-[10px] font-medium text-emerald-400">Productivity</span>
                      </div>
                      <HoverStatRow 
                        label="AI active time" 
                        value={formatProductivityDuration(productivity.aiTimeMs)} 
                        valueColor="text-emerald-400"
                      />
                      <HoverStatRow 
                        label="Est. human equiv." 
                        value={formatProductivityDuration(productivity.estimatedHumanTimeMs)} 
                        valueColor="text-violet-400"
                      />
                      <HoverStatRow 
                        label="Time saved" 
                        value={formatProductivityDuration(productivity.timeSavedMs)} 
                        valueColor="text-emerald-400"
                      />
                      <HoverStatRow 
                        label="Productivity gain" 
                        value={`+${productivity.productivityGain.toFixed(0)}%`} 
                        valueColor="text-emerald-400"
                      />
                    </div>
                  )}
                </TelemetryHoverContent>
              </HoverCard>

              {/* Pending approvals badge */}
              <AnimatePresence>
                {pendingApprovals > 0 && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.8 }}
                    className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30"
                  >
                    <span className="relative flex h-1 w-1">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-1 w-1 bg-amber-500" />
                    </span>
                    <span className="text-[9px] font-semibold text-amber-400">{pendingApprovals}</span>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Divider */}
              <div className="w-px h-3 bg-slate-700/50" />

              {/* Dataset indicator with hover card */}
              <HoverCard
                trigger={
                  <button
                    onClick={() => setShowMountDatasetModal(true)}
                    className={`flex items-center gap-1 px-1.5 py-0.5 rounded transition-all cursor-pointer ${
                      activeDatasetName
                        ? "bg-emerald-500/10 hover:bg-emerald-500/20"
                        : "text-slate-500 hover:bg-white/5 hover:text-slate-400"
                    }`}
                  >
                    <IconDatabase className={`w-2.5 h-2.5 ${activeDatasetName ? "text-emerald-500" : ""}`} />
                    <span className={`text-[9px] ${activeDatasetName ? "font-medium text-emerald-400 max-w-[60px] truncate" : ""}`}>
                      {activeDatasetName || "No data"}
                    </span>
                  </button>
                }
                align="right"
                side="bottom"
              >
                <TelemetryHoverContent title="Dataset" onOpenDetails={() => setShowMountDatasetModal(true)}>
                  {activeDatasetName ? (
                    <>
                      <HoverStatRow label="Name" value={activeDatasetName} valueColor="text-emerald-400" />
                      <div className="text-slate-400 text-[10px] mt-1">
                        Click to change or unmount dataset
                      </div>
                    </>
                  ) : (
                    <div className="text-slate-400">
                      <p className="mb-2">No dataset mounted</p>
                      <p className="text-[10px]">Click to mount a dataset for data analysis, or continue without one.</p>
                    </div>
                  )}
                </TelemetryHoverContent>
              </HoverCard>

              {/* Connection status with hover card */}
              <HoverCard
                trigger={
                  <div className="flex items-center gap-1 px-1 py-0.5 rounded hover:bg-white/5 transition-colors cursor-default">
                    {wsStatus === "open" ? (
                      <IconWifi className="w-2.5 h-2.5 text-emerald-500" />
                    ) : wsStatus === "error" ? (
                      <IconWifiOff className="w-2.5 h-2.5 text-rose-500" />
                    ) : (
                      <IconWifi className="w-2.5 h-2.5 text-amber-500 animate-pulse" />
                    )}
                    <span className={`text-[9px] font-medium ${
                      wsStatus === "open" ? "text-emerald-500" : wsStatus === "error" ? "text-rose-500" : "text-amber-500"
                    }`}>
                      {wsLabel}
                    </span>
                  </div>
                }
                align="right"
                side="bottom"
              >
                <TelemetryHoverContent title="WebSocket Connection">
                  {/* Status with description */}
                  <div className="space-y-1.5">
                    <HoverStatRow 
                      label="Status" 
                      value={wsStatus === "open" ? "Connected" : wsStatus === "error" ? "Error" : "Connecting..."} 
                      valueColor={wsStatus === "open" ? "text-emerald-400" : wsStatus === "error" ? "text-rose-400" : "text-amber-400"}
                    />
                    <p className="text-[10px] text-slate-500 leading-relaxed">
                      {wsStatus === "open" 
                        ? "Real-time connection to backend is active. Agent messages, status updates, and events are streaming live."
                        : wsStatus === "error"
                        ? "Connection lost. The system will automatically attempt to reconnect. Check your network or refresh if the issue persists."
                        : "Establishing connection to backend server. This may take a few seconds on initial load or after a network interruption."}
                    </p>
                  </div>
                  
                  {/* Activity info */}
                  {wsLastMessageAt && (
                    <div className="pt-2 mt-2 border-t border-white/5">
                      <HoverStatRow 
                        label="Last activity" 
                        value={formatTimeAgo(wsLastMessageAt)} 
                      />
                    </div>
                  )}
                  
                  {/* Reconnect count */}
                  {telemetry.wsReconnectCount > 0 && (
                    <div className="pt-2 mt-2 border-t border-white/5">
                      <HoverStatRow 
                        label="Reconnect attempts" 
                        value={telemetry.wsReconnectCount} 
                        valueColor="text-amber-400"
                      />
                      <p className="text-[10px] text-slate-500 mt-1">
                        Connection was restored after {telemetry.wsReconnectCount} attempt{telemetry.wsReconnectCount > 1 ? "s" : ""}.
                      </p>
                    </div>
                  )}
                  
                  {/* Error details */}
                  {wsLastError && (
                    <div className="mt-2 p-2 rounded bg-rose-500/10 border border-rose-500/20">
                      <p className="text-[10px] font-medium text-rose-400 mb-1">Error Details</p>
                      <p className="text-[10px] text-rose-300/80">{wsLastError}</p>
                    </div>
                  )}
                </TelemetryHoverContent>
              </HoverCard>
            </div>
          </div>

          {/* Progress bar when running */}
          <AnimatePresence>
            {stageStatus === "running" && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 2 }}
                exit={{ opacity: 0, height: 0 }}
                className="relative overflow-hidden"
                style={{ backgroundColor: `${stageColor}20` }}
              >
                <motion.div
                  className="h-full rounded-full"
                  style={{ 
                    background: `linear-gradient(90deg, transparent, ${stageColor}, ${stageColor}CC, ${stageColor}, transparent)`,
                    width: "40%",
                  }}
                  initial={{ x: "-100%" }}
                  animate={{ x: "300%" }}
                  transition={{ duration: 1.5, repeat: Infinity, ease: "linear" }}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Stage Info Modal */}
      <StageInfoModal
        stage={stage}
        isOpen={showStageInfoModal}
        onClose={() => setShowStageInfoModal(false)}
      />

      {/* Mount Dataset Modal */}
      <MountDatasetModal
        isOpen={showMountDatasetModal}
        onClose={() => setShowMountDatasetModal(false)}
      />

      {/* Telemetry Modal */}
      <TelemetryModal
        isOpen={showTelemetryModal}
        onClose={() => setShowTelemetryModal(false)}
      />

      {/* Messages area with auto-scroll - min-h-0 is crucial for flex scroll to work */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="flex-1 min-h-0 overflow-y-auto mb-3 px-1 scrollbar-chat-hover"
      >
        {/* Empty state */}
        {timeline.length === 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="h-full flex items-center justify-center"
          >
            <div className="text-center text-slate-500 space-y-2">
              <div className="w-12 h-12 mx-auto rounded-full bg-slate-800/50 border border-slate-700/50 flex items-center justify-center">
                <svg className="w-6 h-6 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                </svg>
              </div>
              <p className="text-sm">Start an analysis to begin</p>
            </div>
          </motion.div>
        )}

        {/* Timeline items */}
        <div className="space-y-3 py-2">
          <AnimatePresence mode="popLayout">
            {timeline.map((item) => {
              if (item.type === "message") {
                return (
                  <MessageBubble key={item.data.id} message={item.data} />
                );
              }
              
              if (item.type === "thinking") {
                return (
                  <motion.div
                    key={`thinking-${item.data.id}`}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    layout
                    className="flex justify-start"
                  >
                    <ThinkingIndicator
                      messageId={item.data.id}
                      content={item.data.content}
                      isActive={item.data.isActive}
                      agentName={stage === 4 ? currentAgentName ?? undefined : undefined}
                      agentIcon={stage === 4 ? currentAgentIcon ?? undefined : undefined}
                      agentColor={stage === 4 ? currentAgentColor ?? undefined : undefined}
                    />
                  </motion.div>
                );
              }
              
              if (item.type === "thinking_history") {
                return (
                  <motion.div
                    key={`thinking-history-${item.data.id}`}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    layout
                    className="flex justify-start"
                  >
                    <ThinkingIndicator
                      messageId={item.data.id}
                      content={item.data.content}
                      isActive={false}
                      agentName={stage === 4 ? item.data.agentName : undefined}
                      agentIcon={stage === 4 ? item.data.agentIcon : undefined}
                      agentColor={stage === 4 ? item.data.agentColor : undefined}
                    />
                  </motion.div>
                );
              }
              
              if (item.type === "delegation") {
                // Legacy delegation card (kept for backward compatibility)
                return (
                  <motion.div
                    key={`delegation-${item.data.id}`}
                    initial={{ opacity: 0, y: 8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    layout
                    className="flex justify-center"
                  >
                    <HandoffCard
                      fromAgent={item.data.fromAgent}
                      toAgent={item.data.toAgent}
                      fromIcon={item.data.fromIcon}
                      toIcon={item.data.toIcon}
                      fromColor={item.data.fromColor}
                      toColor={item.data.toColor}
                      content={item.data.content}
                      stageColor={stageColor}
                    />
                  </motion.div>
                );
              }
              
              if (item.type === "work_thread") {
                // New agent work thread UI (Stage 4)
                return (
                  <motion.div
                    key={`work-thread-${item.data.id}`}
                    initial={{ opacity: 0, y: 8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    layout
                    className="flex justify-start"
                  >
                    <AgentWorkThread
                      thread={item.data}
                      stageColor={stageColor}
                    />
                  </motion.div>
                );
              }
              
              if (item.type === "approval") {
                return (
                  <motion.div
                    key={`approval-${item.data.id}`}
                    initial={{ opacity: 0, y: 8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    layout
                  >
                    <ApprovalCard approval={item.data} send={send} />
                  </motion.div>
                );
              }
              
              return null;
            })}
          </AnimatePresence>
        </div>
      </div>

      {/* Scroll to bottom button */}
      <AnimatePresence>
        {userHasScrolled && !isNearBottom && timeline.length > 0 && (
          <motion.button
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            onClick={() => {
              scrollToBottom("smooth");
              setUserHasScrolled(false);
            }}
            className="absolute bottom-24 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-full bg-slate-800 border border-slate-700/50 text-xs text-slate-300 hover:bg-slate-700 transition-colors shadow-lg flex items-center gap-1.5 z-10"
          >
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 14l-7 7m0 0l-7-7m7 7V3" />
            </svg>
            New messages
          </motion.button>
        )}
      </AnimatePresence>

      {/* Sleek Input Component */}
      {(() => {
        const isRunning = stageStatus === "running";
        const isDisabled = isRunning;
        const isEmpty = !task.trim();
        const canSubmit = !isDisabled && !isEmpty;
        
        return (
          <div className="flex-shrink-0 pt-2">
            {/* Main input row */}
            <div className="relative group">
              {/* Animated glowing border - only when empty and not focused */}
              {/* Animated border glow - continuous smooth sweep */}
              <AnimatePresence>
                {isEmpty && !isDisabled && !isFocused && (
                  <motion.div
                    key={`shimmer-${stage}`}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.3 }}
                    className="absolute -inset-[1px] rounded-xl pointer-events-none overflow-hidden"
                  >
                    {/* Base glow */}
                    <div 
                      className="absolute inset-0 rounded-xl opacity-30"
                      style={{
                        boxShadow: `inset 0 0 20px ${stageColor}30, 0 0 15px ${stageColor}20`,
                      }}
                    />
                    {/* Continuous sweeping shimmer */}
                    <motion.div
                      className="absolute inset-0"
                      style={{
                        background: `linear-gradient(90deg, transparent, ${stageColor}70, transparent)`,
                        width: "50%",
                      }}
                      animate={{
                        x: ["-100%", "300%"],
                      }}
                      transition={{
                        duration: 2,
                        repeat: Infinity,
                        ease: "linear",
                      }}
                    />
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Focus ring */}
              <AnimatePresence>
                {isFocused && (
                  <motion.div
                    key={`focus-${stage}`}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="absolute -inset-[2px] rounded-xl pointer-events-none"
                    style={{
                      background: `linear-gradient(135deg, ${stageColor}40, ${stageColor}20)`,
                      filter: "blur(4px)",
                    }}
                  />
                )}
              </AnimatePresence>
              
              <div 
                className={`relative rounded-xl transition-all duration-200 ${
                  isDisabled 
                    ? "bg-slate-800/40 border border-slate-700/30" 
                    : isFocused
                      ? "bg-slate-900/80 border-2"
                      : "bg-slate-900/60 border border-slate-700/40 hover:border-slate-600/60"
                }`}
                style={{
                  borderColor: isFocused ? `${stageColor}70` : undefined,
                }}
              >
                <div className="flex items-center gap-3 px-2 py-1.5">
                  {/* Reasoning Effort Selector - available for all stages */}
                  {!isDisabled && (
                    <div className="relative" ref={reasoningMenuRef}>
                      <motion.button
                        onClick={() => setShowReasoningMenu(!showReasoningMenu)}
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        className="group flex items-center gap-1 px-2 py-1.5 rounded-lg transition-all duration-200 hover:bg-slate-700/50"
                        title={`Reasoning: ${currentReasoningOption.label}${stage >= 4 ? ` | Max turns: ${maxTurns}` : ''}`}
                      >
                        <span className="text-base">{currentReasoningOption.icon}</span>
                        {stage >= 4 && (
                          <span className="text-[10px] font-medium text-slate-400 bg-slate-700/50 px-1 py-0.5 rounded">
                            {maxTurns}
                          </span>
                        )}
                      </motion.button>

                      {/* Dropdown Menu */}
                      <AnimatePresence>
                        {showReasoningMenu && (
                          <motion.div
                            initial={{ opacity: 0, y: 8, scale: 0.95 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 8, scale: 0.95 }}
                            transition={{ duration: 0.15 }}
                            className="absolute bottom-full left-0 mb-2 w-56 rounded-lg border border-slate-700/60 bg-slate-800/95 backdrop-blur-sm shadow-xl z-50 overflow-hidden"
                          >
                            {/* Reasoning Depth Section */}
                            <div className="px-2.5 py-2 border-b border-slate-700/50">
                              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                                Reasoning Depth
                              </span>
                            </div>
                            <div className="p-1.5">
                              {reasoningOptions.map((option) => (
                                <motion.button
                                  key={option.value}
                                  onClick={() => {
                                    setReasoningEffort(option.value);
                                    if (stage < 4) setShowReasoningMenu(false);
                                  }}
                                  whileHover={{ x: 2 }}
                                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md transition-all duration-150 ${
                                    reasoningEffort === option.value
                                      ? "bg-slate-700/70"
                                      : "hover:bg-slate-700/40"
                                  }`}
                                >
                                  <span className="text-base">{option.icon}</span>
                                  <div className="flex-1 text-left">
                                    <div 
                                      className="text-xs font-medium"
                                      style={{ color: reasoningEffort === option.value ? option.color : "#E2E8F0" }}
                                    >
                                      {option.label}
                                    </div>
                                    <div className="text-[10px] text-slate-500">
                                      {option.description}
                                    </div>
                                  </div>
                                  {reasoningEffort === option.value && (
                                    <motion.div
                                      initial={{ scale: 0 }}
                                      animate={{ scale: 1 }}
                                      className="w-1.5 h-1.5 rounded-full"
                                      style={{ backgroundColor: option.color }}
                                    />
                                  )}
                                </motion.button>
                              ))}
                            </div>

                            {/* Max Turns Section - only for multi-agent stages */}
                            {stage >= 4 && (
                              <>
                                <div className="px-2.5 py-2 border-t border-b border-slate-700/50">
                                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                                    Max Turns
                                  </span>
                                </div>
                                <div className="p-1.5">
                                  <div className="flex flex-wrap gap-1.5">
                                    {maxTurnsOptions.map((option) => (
                                      <motion.button
                                        key={option.value}
                                        onClick={() => {
                                          setMaxTurns(option.value);
                                          setShowReasoningMenu(false);
                                        }}
                                        whileHover={{ scale: 1.05 }}
                                        whileTap={{ scale: 0.95 }}
                                        className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all duration-150 ${
                                          maxTurns === option.value
                                            ? "bg-indigo-500/30 border border-indigo-500/50 text-indigo-300"
                                            : "bg-slate-700/40 border border-slate-600/30 text-slate-400 hover:bg-slate-700/60 hover:text-slate-300"
                                        }`}
                                        title={option.description}
                                      >
                                        {option.label}
                                      </motion.button>
                                    ))}
                                  </div>
                                  <p className="text-[9px] text-slate-500 mt-2 px-1">
                                    {currentMaxTurnsOption.description}
                                  </p>
                                </div>
                              </>
                            )}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  )}

                  {/* Input with animated placeholder */}
                  <div className="flex-1 relative min-h-[24px]">
                    <input
                      ref={inputRef}
                      value={task}
                      onChange={(e) => setTask(e.target.value)}
                      onFocus={() => setIsFocused(true)}
                      onBlur={() => setIsFocused(false)}
                      disabled={isDisabled}
                      className="w-full bg-transparent text-sm text-slate-100 placeholder-transparent focus:outline-none disabled:text-slate-500 disabled:cursor-not-allowed"
                      placeholder=" "
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && canSubmit) {
                          e.preventDefault();
                          startStage();
                        }
                      }}
                    />
                    
                    {/* Animated rotating placeholder */}
                    <AnimatePresence mode="wait">
                      {isEmpty && !isDisabled && (
                        <motion.span
                          key={placeholderIndex}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 0.5, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          transition={{ duration: 0.25 }}
                          className="absolute inset-0 flex items-center text-sm text-slate-500 pointer-events-none select-none"
                        >
                          {placeholderSuggestions[placeholderIndex]}
                        </motion.span>
                      )}
                    </AnimatePresence>
                    
                    {/* Disabled placeholder */}
                    {isDisabled && isEmpty && (
                      <span className="absolute inset-0 flex items-center text-sm text-slate-600 pointer-events-none">
                        Waiting for response...
                      </span>
                    )}
                  </div>

                  {/* Keyboard shortcut hint */}
                  {canSubmit && !isFocused && (
                    <motion.span
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="text-[10px] text-slate-600 hidden sm:block"
                    >
                      ↵
                    </motion.span>
                  )}

                  {/* Submit button */}
                  <motion.button
                    onClick={startStage}
                    disabled={!canSubmit}
                    whileHover={canSubmit ? { scale: 1.02 } : {}}
                    whileTap={canSubmit ? { scale: 0.98 } : {}}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-200 ${
                      canSubmit
                        ? "text-white shadow-lg"
                        : "text-slate-500 bg-slate-700/30"
                    }`}
                    style={{
                      backgroundColor: canSubmit ? stageColor : undefined,
                      boxShadow: canSubmit ? `0 4px 14px ${stageColor}40` : undefined,
                    }}
                  >
                    <span className="whitespace-nowrap">
                      {canSubmit ? `Run S${stage}` : "Type to start"}
                    </span>
                    <IconArrowUp className={`w-3.5 h-3.5 ${canSubmit ? "text-white" : "text-slate-500"}`} />
                  </motion.button>
                </div>
              </div>
            </div>

            {/* Suggestions below input */}
            {!isDisabled && (
              <div className="mt-2">
                <SuggestedTasks 
                  tasks={suggestedTasks} 
                  onSelect={(selectedTask) => {
                    setTask(selectedTask);
                    inputRef.current?.focus();
                  }} 
                  loading={suggestionsLoading} 
                />
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
};
