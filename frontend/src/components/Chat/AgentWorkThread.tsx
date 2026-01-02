import { useState, useRef, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "motion/react";
import type { AgentWorkThread as AgentWorkThreadType } from "../../stores/appStore";
import { MarkdownRenderer } from "./MarkdownRenderer";
import {
  IconTarget,
  IconBrain,
  IconBolt,
  IconCheck,
  IconChevronDown,
  IconBox,
  IconCode,
  IconFileText,
} from "@tabler/icons-react";

type Props = {
  thread: AgentWorkThreadType;
};

/**
 * Parse input content - extract meaningful task from JSON if present
 */
function parseInputContent(input: string | undefined): string {
  if (!input) return "";
  
  // Try to parse as JSON
  try {
    const parsed = JSON.parse(input);
    // Common patterns for task input
    if (typeof parsed === "object") {
      // Try common field names
      if (parsed.input) return String(parsed.input);
      if (parsed.task) return String(parsed.task);
      if (parsed.message) return String(parsed.message);
      if (parsed.query) return String(parsed.query);
      if (parsed.content) return String(parsed.content);
      // If it's an object with other fields, stringify nicely
      return JSON.stringify(parsed, null, 2);
    }
    return String(parsed);
  } catch {
    // Not JSON, return as-is
    return input;
  }
}

/**
 * Format JSON for display - pretty print if valid JSON
 */
function formatForDisplay(content: string | undefined): string {
  if (!content) return "";
  
  try {
    const parsed = JSON.parse(content);
    return JSON.stringify(parsed, null, 2);
  } catch {
    return content;
  }
}

/**
 * Extract container_id from tool call content
 */
function extractContainerId(content: string | undefined): string | null {
  if (!content) return null;
  try {
    const parsed = JSON.parse(content);
    return parsed.container_id || null;
  } catch {
    return null;
  }
}

/**
 * Extract code from code_interpreter call
 */
function extractCode(content: string | undefined): string | null {
  if (!content) return null;
  try {
    const parsed = JSON.parse(content);
    return parsed.code || null;
  } catch {
    return null;
  }
}

export const AgentWorkThread = ({ thread }: Props) => {
  const [isExpanded, setIsExpanded] = useState(true);
  const [showThinking, setShowThinking] = useState(true);
  const [expandedToolCalls, setExpandedToolCalls] = useState<Set<string>>(new Set());
  const thinkingRef = useRef<HTMLDivElement>(null);
  
  const agentIcon = thread.agentIcon || "🤖";
  const agentColor = thread.agentColor || "#8B5CF6";
  
  const isWorking = thread.status === "working";
  const isComplete = thread.status === "complete";
  const hasThinking = thread.thinking && thread.thinking.trim().length > 0;
  const hasToolCalls = thread.toolCalls.length > 0;
  const hasOutput = thread.output && thread.output.trim().length > 0;
  
  // Parse input to extract actual task content
  const parsedInput = useMemo(() => parseInputContent(thread.input), [thread.input]);
  
  // Auto-scroll thinking content while streaming
  useEffect(() => {
    if (isWorking && thinkingRef.current && showThinking) {
      thinkingRef.current.scrollTop = thinkingRef.current.scrollHeight;
    }
  }, [thread.thinking, isWorking, showThinking]);

  // Auto-expand first tool call that has content
  useEffect(() => {
    if (thread.toolCalls.length > 0 && expandedToolCalls.size === 0) {
      const firstWithContent = thread.toolCalls.find(tc => tc.args || tc.result);
      if (firstWithContent) {
        setExpandedToolCalls(new Set([firstWithContent.id]));
      }
    }
  }, [thread.toolCalls, expandedToolCalls.size]);

  // Toggle tool call expansion
  const toggleToolCall = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedToolCalls(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="max-w-2xl w-full"
    >
      <div className="rounded-xl border border-slate-700/40 bg-slate-900/50 overflow-hidden backdrop-blur-sm">
        {/* Header */}
        <button
          onClick={() => setIsExpanded(!isExpanded)}
          className="w-full text-left px-3 py-2.5 flex items-center gap-3 hover:bg-slate-800/30 transition-colors"
        >
          {/* Agent Avatar - Rounded with background */}
          <div 
            className="w-8 h-8 rounded-full flex items-center justify-center text-base flex-shrink-0"
            style={{ backgroundColor: `${agentColor}20` }}
          >
            {agentIcon}
          </div>
          
          {/* Agent Name and Status */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-slate-200">
                {thread.agentName}
              </span>
              {/* Status badge */}
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
                isComplete ? "bg-emerald-500/15 text-emerald-400" : 
                thread.status === "error" ? "bg-red-500/15 text-red-400" : 
                "bg-amber-500/15 text-amber-400"
              }`}>
                {isComplete ? "Done" : thread.status === "error" ? "Error" : "Working"}
              </span>
            </div>
            {/* Tool count */}
            {hasToolCalls && (
              <span className="text-[11px] text-slate-500">
                {thread.toolCalls.length} tool{thread.toolCalls.length !== 1 ? "s" : ""} used
              </span>
            )}
          </div>
          
          {/* Expand/Collapse */}
          <motion.div
            animate={{ rotate: isExpanded ? 180 : 0 }}
            transition={{ duration: 0.15 }}
          >
            <IconChevronDown className="w-4 h-4 text-slate-500" />
          </motion.div>
        </button>

        {/* Expanded Content */}
        <AnimatePresence>
          {isExpanded && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="overflow-hidden"
            >
              <div className="px-3 pb-3 space-y-3 border-t border-slate-700/30 pt-3">
                {/* Task/Input */}
                {parsedInput && (
                  <div>
                    <div className="text-[10px] font-medium text-slate-500 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                      <IconTarget className="w-3 h-3" />
                      <span>Task</span>
                    </div>
                    <div className="bg-slate-800/30 rounded-lg px-3 py-2 border border-slate-700/30">
                      <MarkdownRenderer content={parsedInput} compact />
                    </div>
                  </div>
                )}

                {/* Thinking/Reasoning Stream */}
                {(hasThinking || isWorking) && (
                  <div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowThinking(!showThinking);
                      }}
                      className="text-[10px] font-medium text-slate-500 uppercase tracking-wider mb-1.5 flex items-center gap-1.5 hover:text-slate-400 transition-colors"
                    >
                      <IconBrain className="w-3 h-3" />
                      <span>Reasoning</span>
                      {isWorking && (
                        <span className="ml-1 flex gap-0.5">
                          <span className="w-1 h-1 rounded-full bg-violet-400 animate-bounce" style={{ animationDelay: "0ms" }} />
                          <span className="w-1 h-1 rounded-full bg-violet-400 animate-bounce" style={{ animationDelay: "100ms" }} />
                          <span className="w-1 h-1 rounded-full bg-violet-400 animate-bounce" style={{ animationDelay: "200ms" }} />
                        </span>
                      )}
                      <IconChevronDown className={`w-3 h-3 ml-auto transition-transform ${showThinking ? "rotate-180" : ""}`} />
                    </button>
                    
                    <AnimatePresence>
                      {showThinking && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.15 }}
                        >
                          <div
                            ref={thinkingRef}
                            className="bg-slate-800/20 rounded-lg px-3 py-2 border border-slate-700/20 max-h-64 overflow-y-auto"
                          >
                            {hasThinking ? (
                              <div className="text-slate-400 leading-relaxed">
                                <MarkdownRenderer content={thread.thinking} compact />
                                {isWorking && (
                                  <span className="inline-block w-0.5 h-3 bg-violet-400 animate-pulse ml-0.5 align-middle" />
                                )}
                              </div>
                            ) : (
                              <div className="flex items-center gap-2 text-xs text-slate-500">
                                <span className="flex gap-0.5">
                                  <span className="w-1 h-1 rounded-full bg-slate-500 animate-bounce" style={{ animationDelay: "0ms" }} />
                                  <span className="w-1 h-1 rounded-full bg-slate-500 animate-bounce" style={{ animationDelay: "100ms" }} />
                                  <span className="w-1 h-1 rounded-full bg-slate-500 animate-bounce" style={{ animationDelay: "200ms" }} />
                                </span>
                                <span>Thinking...</span>
                              </div>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}

                {/* Tool Calls */}
                {hasToolCalls && (
                  <div>
                    <div className="text-[10px] font-medium text-slate-500 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                      <IconBolt className="w-3 h-3" />
                      <span>Tools ({thread.toolCalls.length})</span>
                    </div>
                    <div className="space-y-1.5">
                      {thread.toolCalls.map((tc) => {
                        const isToolExpanded = expandedToolCalls.has(tc.id);
                        const containerId = extractContainerId(tc.args) || extractContainerId(tc.result);
                        const code = extractCode(tc.args);
                        const formattedArgs = formatForDisplay(tc.args);
                        
                        return (
                          <div 
                            key={tc.id}
                            className="rounded-lg border border-slate-700/30 overflow-hidden bg-slate-800/20"
                          >
                            {/* Tool Header */}
                            <button
                              onClick={(e) => toggleToolCall(tc.id, e)}
                              className="w-full px-2.5 py-2 flex items-center gap-2 text-left hover:bg-slate-700/20 cursor-pointer transition-colors"
                            >
                              <span className={`w-2 h-2 rounded-full flex-shrink-0 ${tc.status === "complete" ? "bg-emerald-500" : "bg-amber-400 animate-pulse"}`} />
                              <span className="text-xs font-mono text-slate-300 flex-1 truncate">
                                {tc.name}
                              </span>
                              {containerId && (
                                <span className="text-[10px] text-cyan-400/70 font-mono hidden sm:block" title={containerId}>
                                  {containerId.slice(0, 8)}...
                                </span>
                              )}
                              <IconChevronDown className={`w-3.5 h-3.5 text-slate-500 transition-transform ${isToolExpanded ? "rotate-180" : ""}`} />
                            </button>
                            
                            {/* Tool Details */}
                            <AnimatePresence>
                              {isToolExpanded && (
                                <motion.div
                                  initial={{ height: 0, opacity: 0 }}
                                  animate={{ height: "auto", opacity: 1 }}
                                  exit={{ height: 0, opacity: 0 }}
                                  transition={{ duration: 0.15 }}
                                  className="overflow-hidden"
                                >
                                  <div className="border-t border-slate-700/30 px-2.5 py-2.5 space-y-2.5">
                                    {/* Container ID */}
                                    {containerId && (
                                      <div className="flex items-center gap-2 text-[10px] text-cyan-400 font-mono bg-cyan-500/10 rounded px-2 py-1 border border-cyan-500/20">
                                        <IconBox className="w-3 h-3" />
                                        <code className="select-all">{containerId}</code>
                                      </div>
                                    )}
                                    
                                    {/* Code Preview */}
                                    {code && (
                                      <div>
                                        <div className="text-[10px] font-medium text-slate-500 mb-1 uppercase tracking-wider flex items-center gap-1.5">
                                          <IconCode className="w-3 h-3" />
                                          <span>Code</span>
                                        </div>
                                        <pre className="text-[11px] text-emerald-400 bg-slate-900/60 rounded-lg px-3 py-2 overflow-x-auto overflow-y-auto whitespace-pre-wrap font-mono leading-relaxed border border-slate-700/30" style={{ maxHeight: "300px" }}>
                                          {code}
                                        </pre>
                                      </div>
                                    )}
                                    
                                    {/* Full Request */}
                                    <details className="group">
                                      <summary className="text-[10px] font-medium text-slate-500 uppercase tracking-wider cursor-pointer hover:text-slate-400 transition-colors flex items-center gap-1.5">
                                        <IconFileText className="w-3 h-3" />
                                        <span>Request</span>
                                        <IconChevronDown className="w-3 h-3 ml-auto transition-transform group-open:rotate-180" />
                                      </summary>
                                      <pre className="mt-1.5 text-[10px] text-slate-400 bg-slate-900/40 rounded-lg px-3 py-2 overflow-x-auto overflow-y-auto whitespace-pre-wrap font-mono leading-relaxed border border-slate-700/20" style={{ maxHeight: "400px" }}>
                                        {formattedArgs || "(no arguments)"}
                                      </pre>
                                    </details>
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Final Output */}
                {hasOutput && (
                  <div>
                    <div className="text-[10px] font-medium text-emerald-500 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                      <IconCheck className="w-3 h-3" />
                      <span>Result</span>
                    </div>
                    <div className="bg-emerald-500/5 rounded-lg px-3 py-2 border border-emerald-500/20">
                      <MarkdownRenderer content={thread.output!} compact />
                    </div>
                  </div>
                )}
                
                {/* Working indicator when no output yet */}
                {isWorking && !hasOutput && !hasThinking && (
                  <div className="flex items-center gap-2 py-2 text-xs text-slate-500">
                    <span className="flex gap-0.5">
                      <span className="w-1 h-1 rounded-full bg-slate-500 animate-bounce" style={{ animationDelay: "0ms" }} />
                      <span className="w-1 h-1 rounded-full bg-slate-500 animate-bounce" style={{ animationDelay: "100ms" }} />
                      <span className="w-1 h-1 rounded-full bg-slate-500 animate-bounce" style={{ animationDelay: "200ms" }} />
                    </span>
                    <span>Starting...</span>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
};
