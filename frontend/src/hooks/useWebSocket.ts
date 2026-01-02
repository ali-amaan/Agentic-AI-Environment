import { useEffect, useRef } from "react";
import { nanoid } from "nanoid";
import { API_WS_URL } from "../utils/api";
import { useAppStore } from "../stores/appStore";
import type { WSMessage } from "../types";

export const useWebSocket = () => {
  const sessionId = useAppStore((s) => s.sessionId);
  const addMessage = useAppStore((s) => s.addMessage);
  const upsertMessage = useAppStore((s) => s.upsertMessage);
  const appendToMessage = useAppStore((s) => s.appendToMessage);
  const appendToThinking = useAppStore((s) => s.appendToThinking);
  const endThinking = useAppStore((s) => s.endThinking);
  const addLog = useAppStore((s) => s.addLog);
  const upsertLog = useAppStore((s) => s.upsertLog);
  const appendToLog = useAppStore((s) => s.appendToLog);
  const upsertApproval = useAppStore((s) => s.upsertApproval);
  const setSuggestedTasks = useAppStore((s) => s.setSuggestedTasks);
  const setSuggestionsLoading = useAppStore((s) => s.setSuggestionsLoading);
  const upsertStatus = useAppStore((s) => s.upsertStatus);
  const addTrace = useAppStore((s) => s.addTrace);
  const setWsStatus = useAppStore((s) => s.setWsStatus);
  const touchWsMessage = useAppStore((s) => s.touchWsMessage);
  const setStageStatus = useAppStore((s) => s.setStageStatus);
  const setActiveRun = useAppStore((s) => s.setActiveRun);
  // Telemetry actions
  const startStageRun = useAppStore((s) => s.startStageRun);
  const completeStageRun = useAppStore((s) => s.completeStageRun);
  const incrementToolCalls = useAppStore((s) => s.incrementToolCalls);
  const incrementApiCalls = useAppStore((s) => s.incrementApiCalls);
  const incrementErrors = useAppStore((s) => s.incrementErrors);
  const incrementWsReconnects = useAppStore((s) => s.incrementWsReconnects);
  // Agent delegation tracking (Stage 4 agents-as-tools)
  const addAgentDelegation = useAppStore((s) => s.addAgentDelegation);
  const setCurrentAgent = useAppStore((s) => s.setCurrentAgent);
  const agentPool = useAppStore((s) => s.agentPool);
  // Agent work thread tracking (Stage 4 agent work lifecycle)
  const addWorkThread = useAppStore((s) => s.addWorkThread);
  const appendToWorkThreadThinking = useAppStore((s) => s.appendToWorkThreadThinking);
  const addToolCallToWorkThread = useAppStore((s) => s.addToolCallToWorkThread);
  const updateToolCallResult = useAppStore((s) => s.updateToolCallResult);
  const completeWorkThread = useAppStore((s) => s.completeWorkThread);
  const socketRef = useRef<WebSocket | null>(null);
  const reconnectRef = useRef<number>(0);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Track which message IDs are thinking messages (not regular chat bubbles)
  const thinkingMessageIds = useRef<Set<string>>(new Set());
  // Buffer initial content to detect thinking messages even if marker is split across deltas
  const pendingMessageBuffers = useRef<Map<string, string>>(new Map());
  // Use a constant ID for the current thinking session - all thinking content goes to the same block
  const THINKING_SESSION_ID = "current-thinking-session";

  useEffect(() => {
    if (!sessionId) return;
    let disposed = false;
    const connect = () => {
      setWsStatus("connecting");
      const ws = new WebSocket(`${API_WS_URL}/${sessionId}`);
      socketRef.current = ws;

      ws.onopen = () => {
        const wasReconnect = reconnectRef.current > 0;
        reconnectRef.current = 0;
        setWsStatus("open");
        
        // Log reconnection for debugging
        if (wasReconnect) {
          console.log("[useWebSocket] Reconnected - buffered messages will be replayed by server");
        }
      };

      ws.onclose = () => {
        if (disposed) return;
        setWsStatus("reconnecting");
        incrementWsReconnects();
        if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
        reconnectTimer.current = setTimeout(() => {
          reconnectRef.current += 1;
          connect();
        }, Math.min(5000, 500 + reconnectRef.current * 500));
      };

      ws.onerror = (err) => {
        setWsStatus("error", (err as unknown as Error)?.message);
      };

      ws.onmessage = (event) => {
        touchWsMessage();
        const data = JSON.parse(event.data) as WSMessage;
        
        // Handle ping/pong heartbeat
        if (data.type === "ping") {
          // Respond with pong to keep connection alive
          try {
            ws.send(JSON.stringify({ type: "pong" }));
          } catch {
            // Connection might be closing, ignore
          }
          return;
        }
        
        // Handle run status sync (sent on reconnection)
        if (data.type === "run_status_sync") {
          console.log("[useWebSocket] Received run_status_sync:", data);
          if (data.status === "running" && data.run_id) {
            setActiveRun(data.run_id);
            setStageStatus("running");
          } else if (data.status === "complete") {
            setStageStatus("complete");
            if (data.run_id) {
              completeStageRun(data.run_id);
            }
          } else if (data.status === "error") {
            setStageStatus("error");
          }
          return;
        }
        
        if (data.type === "chat_start") {
          // Initialize buffer for this message - we'll determine type from content
          pendingMessageBuffers.current.set(data.message_id, "");
        } else if (data.type === "chat_delta") {
          const msgId = data.message_id;
          const delta = data.delta ?? "";
          
          // Already identified as thinking message - append to the single thinking session
          if (thinkingMessageIds.current.has(msgId)) {
            appendToThinking(THINKING_SESSION_ID, delta);
            return;
          }
          
          // Check if there's a buffer for this message (still determining type)
          const buffer = pendingMessageBuffers.current.get(msgId);
          if (buffer !== undefined) {
            // Append to buffer
            const newBuffer = buffer + delta;
            pendingMessageBuffers.current.set(msgId, newBuffer);
            
            // Check if we can determine the type now
            // Look for thinking marker in accumulated buffer
            if (newBuffer.includes("**Thinking summary:**") || newBuffer.includes("**Thinking")) {
              // It's a thinking message - use constant session ID so all thinking goes to same block
              thinkingMessageIds.current.add(msgId);
              pendingMessageBuffers.current.delete(msgId);
              appendToThinking(THINKING_SESSION_ID, newBuffer);
            } else if (newBuffer.length > 50 || !newBuffer.startsWith("*")) {
              // Enough content to determine it's NOT a thinking message, or doesn't start with asterisk
              // End any active thinking session first (save to history)
              endThinking(THINKING_SESSION_ID);
              pendingMessageBuffers.current.delete(msgId);
              appendToMessage(msgId, newBuffer, data.sender ?? "assistant");
            }
            // Otherwise, keep buffering
          } else {
            // No buffer - check if this delta indicates thinking or just append to message
            if (delta.includes("**Thinking summary:**") || delta.includes("**Thinking")) {
              thinkingMessageIds.current.add(msgId);
              appendToThinking(THINKING_SESSION_ID, delta);
            } else {
              // Regular message - end any active thinking session first
              endThinking(THINKING_SESSION_ID);
              appendToMessage(msgId, delta, data.sender ?? "assistant");
            }
          }
        } else if (data.type === "chat_end") {
          const msgId = data.message_id;
          
          // Flush any remaining buffer as regular message
          const buffer = pendingMessageBuffers.current.get(msgId);
          if (buffer) {
            appendToMessage(msgId, buffer, data.sender ?? "assistant");
            pendingMessageBuffers.current.delete(msgId);
          }
          
          // Check if this was a thinking message
          if (thinkingMessageIds.current.has(msgId)) {
            // Just remove from set - DON'T end thinking yet
            // We'll end thinking when a non-thinking message starts
            thinkingMessageIds.current.delete(msgId);
          }
        } else if (data.type === "chat_message") {
          addMessage({
            id: data.message_id ?? nanoid(),
            sender: data.sender ?? "assistant",
            content: data.content ?? "",
            timestamp: Date.now(),
          });
        } else if (data.type === "agent_log") {
          addLog({
            id: nanoid(),
            agent: data.agent ?? "agent",
            action: data.action ?? "",
            summary: data.summary ?? "",
            timestamp: data.ts ?? Date.now(),
            runId: data.run_id,
            stage: data.stage,
            ts: data.ts,
          });
        } else if (data.type === "agent_log_start") {
          upsertLog({
            id: data.log_id,
            agent: data.agent ?? "agent",
            action: data.action ?? "",
            summary: "",
            timestamp: data.ts ?? Date.now(),
            runId: data.run_id,
            stage: data.stage,
            ts: data.ts,
          });
        } else if (data.type === "agent_log_delta") {
          appendToLog(
            data.log_id,
            data.delta ?? "",
            { agent: data.agent ?? "agent", action: "llm_summary", runId: data.run_id, stage: data.stage, ts: data.ts },
          );
        } else if (data.type === "agent_log_end") {
          // no-op; log entry is already built via deltas
        } else if (data.type === "agent_status") {
          upsertStatus({
            agent: data.agent ?? "agent",
            status: data.status,
            label: data.label,
            details: data.details,
            runId: data.run_id,
            stage: data.stage,
            ts: data.ts ?? Date.now(),
          });
          if (data.status === "running" && data.run_id) {
            setActiveRun(data.run_id);
            setStageStatus("running");
            // Track telemetry
            if (data.stage) {
              startStageRun(data.run_id, data.stage);
            }
          }
          if (data.status === "done" && data.run_id) {
            setStageStatus("complete");
            completeStageRun(data.run_id);
          }
          if (data.status === "error") {
            setStageStatus("error");
            incrementErrors();
          }
        } else if (data.type === "agent_trace") {
          const trace = {
            agent: data.agent ?? "agent",
            traceId: data.trace_id ?? nanoid(),
            kind: data.kind,
            title: data.title,
            content: data.content,
            meta: data.meta,
            runId: data.run_id,
            stage: data.stage,
            ts: data.ts ?? Date.now(),
          };
          addTrace(trace);
          
          // Route trace events to the thinking UI
          const traceKind = data.kind ?? "";
          
          // Helper to get agent info from pool
          const getAgentInfo = (name: string) => {
            const agent = agentPool.find(a => 
              a.display_name === name || 
              a.id === name.toLowerCase().replace(/\s+/g, '_')
            );
            return agent ? { icon: agent.icon, color: agent.color } : { icon: undefined, color: undefined };
          };
          
          // Handle agent tool calls (Stage 4 agents-as-tools pattern)
          if (traceKind === "agent_tool_call") {
            // Manager is delegating to a specialist agent - create new work thread
            const toAgent = String(data.meta?.specialist_agent ?? "Specialist");
            const toAgentId = String(data.meta?.agent_id ?? toAgent.toLowerCase().replace(/\s+/g, '_'));
            const toInfo = getAgentInfo(toAgent);
            
            // Add delegation announcement to Manager's thinking
            const delegationNote = `**🤖 Delegating to ${toAgent}**\n${data.content ? `Task: ${data.content.slice(0, 150)}${data.content.length > 150 ? "..." : ""}` : ""}\n\n`;
            appendToThinking(THINKING_SESSION_ID, delegationNote);
            
            // Create a new work thread for this specialist
            const threadId = `thread-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
            addWorkThread({
              id: threadId,
              agentId: toAgentId,
              agentName: toAgent,
              agentIcon: toInfo.icon,
              agentColor: toInfo.color,
              input: data.content || undefined,
              status: "working",
              thinking: "",
              toolCalls: [],
              timestamp: Date.now(),
            });
            
            // Update current agent to show specialist is working
            setCurrentAgent(toAgent, toInfo.icon, toInfo.color);
            
          } else if (traceKind === "agent_tool_result") {
            // Specialist completed - mark work thread as complete
            const specialistName = String(data.meta?.specialist_agent ?? "Specialist");
            const resultContent = data.content ?? "";
            
            // Complete the work thread with output
            completeWorkThread(specialistName, resultContent);
            
            // Add completion note to Manager's thinking
            const completionNote = `**✅ ${specialistName} completed**\n${resultContent ? `Result: ${resultContent.slice(0, 200)}${resultContent.length > 200 ? "..." : ""}` : ""}\n\n`;
            appendToThinking(THINKING_SESSION_ID, completionNote);
            
            // Manager is back in control
            const managerInfo = getAgentInfo("Manager");
            setCurrentAgent("Manager", managerInfo.icon, managerInfo.color);
            
          } else if (traceKind === "handoff") {
            // Legacy handoff support (kept for backwards compatibility)
            endThinking(THINKING_SESSION_ID);
            
            const fromAgent = String(data.meta?.from_agent ?? data.agent ?? "Agent");
            const toAgent = String(data.meta?.to_agent ?? "Next Agent");
            const fromInfo = getAgentInfo(fromAgent);
            const toInfo = getAgentInfo(toAgent);
            
            addAgentDelegation({
              id: `handoff-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              fromAgent,
              toAgent,
              fromIcon: fromInfo.icon,
              toIcon: toInfo.icon,
              fromColor: fromInfo.color,
              toColor: toInfo.color,
              content: data.content || undefined,
              timestamp: Date.now(),
            });
            
            setCurrentAgent(toAgent, toInfo.icon, toInfo.color);
            
          } else if (traceKind === "thinking") {
            // Reasoning from the model
            const agentName = data.agent ?? "Agent";
            const content = data.content ?? "";
            const isNested = data.meta?.is_nested_agent === true;
            const isDelta = data.meta?.is_delta === true;
            
            // Only add if there's actual content
            if (content && content.trim() && !content.includes("content=None")) {
              if (isNested) {
                // Nested agent thinking - append to work thread
                appendToWorkThreadThinking(agentName, isDelta ? content : `**💭 Reasoning:**\n${content}\n\n`);
              } else {
                // Manager or main agent reasoning - append to main thinking session
                const thinkingEntry = `**💭 ${agentName} reasoning:**\n${content}\n\n`;
                appendToThinking(THINKING_SESSION_ID, thinkingEntry);
              }
            }
          } else if (traceKind === "tool_call") {
            // Tool being called
            const agentName = data.agent ?? "Agent";
            const toolName = String(data.meta?.tool ?? data.title ?? "tool");
            const isNested = data.meta?.is_nested_agent === true;
            const toolId = `tool-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
            
            // For code_interpreter, the tool call already contains the complete output
            // Parse the content to extract code and detect if it's completed
            let toolArgs = data.content || undefined;
            let toolResult: string | undefined = undefined;
            let displayCode: string | undefined = undefined;
            
            if (data.content) {
              try {
                const parsed = JSON.parse(data.content);
                // Extract code for display
                if (parsed.code) {
                  displayCode = parsed.code;
                }
                // Check if this is a completed code_interpreter call
                if (parsed.status === "completed") {
                  // The full JSON is the result - includes container_id, outputs, etc.
                  toolResult = data.content;
                }
              } catch {
                // Not JSON, use as-is
              }
            }
            
            if (isNested) {
              // Nested agent tool call - add to work thread
              addToolCallToWorkThread(agentName, {
                id: toolId,
                name: toolName,
                args: toolArgs,
              });
              
              // If already completed (code_interpreter), update result immediately
              if (toolResult) {
                // Small delay to ensure tool call is added first
                setTimeout(() => {
                  updateToolCallResult(agentName, toolName, toolResult!);
                }, 10);
              }
              
              // Append code to thinking stream if present
              if (displayCode) {
                appendToWorkThreadThinking(agentName, `**🔧 ${toolName}:**\n\`\`\`python\n${displayCode}\n\`\`\`\n\n`);
              } else {
                appendToWorkThreadThinking(agentName, `**🔧 ${toolName}**\n\n`);
              }
            } else {
              // Manager tool call - append to thinking session
              let toolEntry = `**🔧 ${agentName}** calling: ${toolName}\n`;
              if (data.content && data.content.trim()) {
                toolEntry += `${data.content}\n`;
              }
              toolEntry += `\n`;
              appendToThinking(THINKING_SESSION_ID, toolEntry);
            }
          } else if (traceKind === "tool_result") {
            // Tool result
            const agentName = data.agent ?? "Agent";
            const resultContent = data.content ?? "";
            const isNested = data.meta?.is_nested_agent === true;
            const toolName = String(data.meta?.tool || data.title || "Tool");
            
            if (isNested && resultContent.trim()) {
              // Nested agent tool result - update work thread tool call by name
              updateToolCallResult(agentName, toolName, resultContent);
              // Append to thinking (no truncation - full content in expandable tool call)
              appendToWorkThreadThinking(agentName, `**✅ ${toolName} completed**\n\n`);
            } else if (resultContent.trim()) {
              // Manager tool result - append to thinking session
              const resultEntry = `**✅ ${toolName} output:**\n${resultContent}\n\n`;
              appendToThinking(THINKING_SESSION_ID, resultEntry);
            }
          }
          
          // Track telemetry based on trace kind
          if (data.kind === "tool_call" || data.kind === "agent_tool_call") {
            incrementToolCalls();
          } else if (data.kind === "api_request") {
            incrementApiCalls();
          } else if (data.kind === "error") {
            incrementErrors();
          }
        } else if (data.type === "approval_request") {
          console.log("[useWebSocket] Received approval_request with id:", data.id);
          upsertApproval({ id: data.id!, proposal: data.proposal ?? "", agent: data.agent ?? "agent", status: "pending" });
        } else if (data.type === "stage_complete") {
          addLog({
            id: nanoid(),
            agent: "system",
            action: "stage_complete",
            summary: data.report ?? "Stage complete.",
            timestamp: Date.now(),
            runId: data.run_id,
            stage: data.stage,
          });
          setStageStatus("complete");
          // Finalize any active thinking session by moving to history
          endThinking(THINKING_SESSION_ID);
          // Show loading state while waiting for follow-up suggestions
          setSuggestionsLoading(true);
        } else if (data.type === "suggested_tasks") {
          setSuggestedTasks(data.tasks ?? []);
        } else if (data.type === "file_attachment") {
          // File attachment from the backend (e.g., generated images)
          // Add as a chat message with file data
          addMessage({
            id: nanoid(),
            sender: data.sender ?? "assistant",
            content: `📎 ${data.file_name ?? "File"}`,
            timestamp: Date.now(),
            fileData: {
              type: (data.file_type as "file" | "image" | "pdf") ?? "file",
              name: data.file_name ?? "file",
              mimeType: data.mime_type ?? "application/octet-stream",
              data: data.file_data ?? "",
            },
          });
        } else if (data.type === "error") {
          addMessage({ id: nanoid(), sender: "system", content: data.message ?? "Error", timestamp: Date.now() });
          setWsStatus("error", data.message);
          incrementErrors();
        }
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      if (socketRef.current) socketRef.current.close();
    };
  }, [
    sessionId,
    addMessage,
    addLog,
    upsertLog,
    appendToLog,
    upsertApproval,
    setSuggestedTasks,
    setSuggestionsLoading,
    upsertMessage,
    appendToMessage,
    appendToThinking,
    endThinking,
    upsertStatus,
    addTrace,
    setWsStatus,
    touchWsMessage,
    setStageStatus,
    setActiveRun,
    startStageRun,
    completeStageRun,
    incrementToolCalls,
    incrementApiCalls,
    incrementErrors,
    incrementWsReconnects,
    addAgentDelegation,
    setCurrentAgent,
    agentPool,
  ]);

  const send = (message: WSMessage) => {
    if (!socketRef.current) {
      console.error("[useWebSocket] Cannot send - socket is null");
      return;
    }
    if (socketRef.current.readyState !== WebSocket.OPEN) {
      console.error("[useWebSocket] Cannot send - socket not open, readyState:", socketRef.current.readyState);
      return;
    }
    console.log("[useWebSocket] Sending message:", message.type, message);
    socketRef.current.send(JSON.stringify(message));
    console.log("[useWebSocket] Message sent successfully");
  };

  return { send };
};
