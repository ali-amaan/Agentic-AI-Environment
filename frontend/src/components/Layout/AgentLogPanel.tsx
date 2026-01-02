import { useState, useMemo, useRef, useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useAppStore } from "../../stores/appStore";
import {
  IconBrain,
  IconPlayerPlay,
  IconCheck,
  IconAlertTriangle,
  IconMessage,
  IconChevronDown,
  IconTerminal2,
} from "@tabler/icons-react";

/**
 * Format timestamp to HH:MM:SS
 */
function formatTime(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleTimeString("en-US", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

/**
 * Get icon and color for action type
 */
function getActionMeta(action: string, status?: string): { icon: React.ReactNode; color: string; bg: string } {
  if (action === "reasoning_summary" || action === "llm_summary") {
    return {
      icon: <IconBrain className="w-3.5 h-3.5" />,
      color: "text-violet-400",
      bg: "bg-violet-500/10",
    };
  }
  if (action === "stage1_start" || action === "stage2_start" || action === "stage3_start" || action === "stage4_start" || action === "stage5_start") {
    return {
      icon: <IconPlayerPlay className="w-3.5 h-3.5" />,
      color: "text-blue-400",
      bg: "bg-blue-500/10",
    };
  }
  if (action === "stage_complete" || action.includes("complete")) {
    return {
      icon: <IconCheck className="w-3.5 h-3.5" />,
      color: "text-emerald-400",
      bg: "bg-emerald-500/10",
    };
  }
  if (action === "error" || status === "error") {
    return {
      icon: <IconAlertTriangle className="w-3.5 h-3.5" />,
      color: "text-red-400",
      bg: "bg-red-500/10",
    };
  }
  return {
    icon: <IconMessage className="w-3.5 h-3.5" />,
    color: "text-slate-400",
    bg: "bg-slate-500/10",
  };
}

/**
 * Parse thinking content into clean bullet points
 */
function parseLogContent(summary: string): string[] {
  // Remove markdown bold markers and split into lines
  const cleaned = summary.replace(/\*\*/g, "").trim();
  const lines = cleaned.split("\n").filter((l) => l.trim());
  return lines;
}

export const AgentLogPanel = () => {
  const logs = useAppStore((s) => s.logs);
  const statuses = useAppStore((s) => s.statuses);
  const traces = useAppStore((s) => s.traces);
  const showRawTraces = useAppStore((s) => s.showRawTraces);
  const setShowRawTraces = useAppStore((s) => s.setShowRawTraces);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom on new logs
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [logs.length]);

  const filteredTraces = useMemo(() => {
    if (!showRawTraces) return {};
    const map: Record<string, typeof traces> = {};
    logs.forEach((log) => {
      map[log.id] = traces.filter(
        (t) => (log.runId && t.runId === log.runId) || t.agent === log.agent
      );
    });
    return map;
  }, [logs, traces, showRawTraces]);

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="flex-shrink-0 flex items-center justify-between px-3 py-2 border-b border-white/5">
        <div className="flex items-center gap-2">
          <IconTerminal2 className="w-4 h-4 text-slate-500" />
          <span className="text-xs font-medium text-slate-300">Activity Log</span>
          <span className="text-[10px] text-slate-500 font-mono">{logs.length}</span>
        </div>
        <label className="flex items-center gap-1.5 text-[10px] text-slate-500 cursor-pointer hover:text-slate-400 transition-colors">
          <input
            type="checkbox"
            className="w-3 h-3 rounded border-slate-600 bg-slate-800 accent-emerald-500"
            checked={showRawTraces}
            onChange={(e) => setShowRawTraces(e.target.checked)}
          />
          Traces
        </label>
      </div>

      {/* Log entries */}
      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto scrollbar-chat-hover">
        {logs.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center px-4">
            <IconTerminal2 className="w-8 h-8 text-slate-700 mb-2" />
            <p className="text-xs text-slate-500">Activity will appear here</p>
          </div>
        ) : (
          <div className="py-2">
            <AnimatePresence initial={false}>
              {logs.map((log, idx) => {
                const isOpen = expanded[log.id];
                const agentStatus = statuses[log.agent];
                const traceList = filteredTraces[log.id] || [];
                const meta = getActionMeta(log.action, agentStatus?.status);
                const contentLines = parseLogContent(log.summary);
                const previewText = contentLines[0]?.slice(0, 50) || log.summary.slice(0, 50);
                const hasMoreContent = contentLines.length > 1 || log.summary.length > 50;
                const isThinking = log.action === "reasoning_summary" || log.action === "llm_summary";

                return (
                  <motion.div
                    key={log.id}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    className="group"
                  >
                    <div
                      className={`flex gap-2 px-3 py-1.5 hover:bg-white/[0.02] transition-colors cursor-pointer ${
                        isOpen ? "bg-white/[0.02]" : ""
                      }`}
                      onClick={() => setExpanded((prev) => ({ ...prev, [log.id]: !prev[log.id] }))}
                    >
                      {/* Timestamp */}
                      <div className="flex-shrink-0 w-14">
                        <span className="font-mono text-[10px] text-slate-600">
                          {formatTime(log.timestamp)}
                        </span>
                      </div>

                      {/* Icon */}
                      <div className={`flex-shrink-0 mt-0.5 ${meta.color}`}>{meta.icon}</div>

                      {/* Content */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline gap-2">
                          <span className={`text-xs font-medium ${meta.color}`}>
                            {log.agent}
                          </span>
                          {log.stage && (
                            <span className="text-[9px] font-mono text-slate-600 uppercase">
                              S{log.stage}
                            </span>
                          )}
                          {agentStatus?.label && (
                            <span className="text-[9px] text-slate-500">{agentStatus.label}</span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-300 truncate mt-0.5">
                          {isOpen ? "" : previewText}
                          {!isOpen && hasMoreContent && (
                            <span className="text-slate-600">...</span>
                          )}
                        </p>

                        {/* Expanded content */}
                        <AnimatePresence>
                          {isOpen && (
                            <motion.div
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: "auto", opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              transition={{ duration: 0.15 }}
                              className="overflow-hidden"
                            >
                              <div className={`mt-2 rounded-lg p-2.5 ${meta.bg} border border-white/5`}>
                                {isThinking ? (
                                  <ul className="space-y-1.5">
                                    {contentLines.map((line, i) => (
                                      <li
                                        key={i}
                                        className="flex items-start gap-2 text-[11px] text-slate-300"
                                      >
                                        <span className={`mt-1.5 w-1 h-1 rounded-full flex-shrink-0 ${
                                          meta.color.replace("text-", "bg-")
                                        }`} />
                                        <span className="leading-relaxed">{line.replace(/^[-•]\s*/, "")}</span>
                                      </li>
                                    ))}
                                  </ul>
                                ) : (
                                  <pre className="text-[11px] text-slate-300 whitespace-pre-wrap font-sans leading-relaxed">
                                    {log.summary}
                                  </pre>
                                )}
                              </div>

                              {/* Traces */}
                              {traceList.length > 0 && (
                                <div className="mt-2 space-y-1">
                                  <p className="text-[9px] font-mono text-slate-600 uppercase tracking-wide">
                                    Traces ({traceList.length})
                                  </p>
                                  {traceList.map((trace) => (
                                    <div
                                      key={trace.traceId}
                                      className="text-[10px] bg-black/30 border border-white/5 rounded p-2"
                                    >
                                      <div className="flex items-center justify-between text-slate-500">
                                        <span className="font-mono uppercase">{trace.kind}</span>
                                        {trace.ts && (
                                          <span className="font-mono">{formatTime(trace.ts)}</span>
                                        )}
                                      </div>
                                      {trace.title && (
                                        <p className="text-slate-300 mt-1">{trace.title}</p>
                                      )}
                                      {trace.content && (
                                        <pre className="text-[10px] text-slate-400 mt-1 whitespace-pre-wrap font-mono">
                                          {trace.content.slice(0, 500)}
                                          {trace.content.length > 500 && "..."}
                                        </pre>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>

                      {/* Expand indicator */}
                      {hasMoreContent && (
                        <motion.div
                          animate={{ rotate: isOpen ? 180 : 0 }}
                          transition={{ duration: 0.15 }}
                          className="flex-shrink-0 text-slate-600 opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <IconChevronDown className="w-3 h-3" />
                        </motion.div>
                      )}
                    </div>

                    {/* Separator line */}
                    {idx < logs.length - 1 && (
                      <div className="ml-[4.5rem] border-b border-white/[0.03]" />
                    )}
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* Status bar */}
      {Object.keys(statuses).length > 0 && (
        <div className="flex-shrink-0 px-3 py-1.5 border-t border-white/5 bg-black/30 overflow-x-auto scrollbar-none">
          <div className="flex items-center gap-1.5">
            {Object.entries(statuses).map(([agent, status]) => {
              const dotColors: Record<string, string> = {
                thinking: "bg-amber-400",
                running: "bg-emerald-400",
                done: "bg-slate-500",
                error: "bg-red-400",
                idle: "bg-slate-600",
              };
              const textColors: Record<string, string> = {
                thinking: "text-amber-400",
                running: "text-emerald-400",
                done: "text-slate-500",
                error: "text-red-400",
                idle: "text-slate-600",
              };
              return (
                <div 
                  key={agent} 
                  className="flex items-center gap-1 flex-shrink-0"
                  title={`${agent}: ${status.status}${status.label ? ` - ${status.label}` : ''}`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${dotColors[status.status] || "bg-slate-600"} ${
                      status.status === "thinking" || status.status === "running" ? "animate-pulse" : ""
                    }`}
                  />
                  <span className={`text-[10px] font-medium ${textColors[status.status] || "text-slate-500"}`}>
                    {agent}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
