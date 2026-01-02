import { create } from "zustand";
import type { AgentLog, AgentStatus, AgentTrace, ChatMessage, AgentPoolItem } from "../types";

export type ApprovalRequest = {
  id: string;
  proposal: string;
  agent: string;
  status: "pending" | "approved" | "rejected";
};

export type ThinkingState = {
  id: string;
  content: string;
  isActive: boolean;
  timestamp: number;
};

export type ThinkingHistoryItem = {
  id: string;
  content: string;
  timestamp: number;
  agentName?: string;
  agentIcon?: string;
  agentColor?: string;
};

// Agent delegation item (used for both agents-as-tools pattern and legacy handoffs)
export type AgentDelegationItem = {
  id: string;
  fromAgent: string;
  toAgent: string;
  fromIcon?: string;
  toIcon?: string;
  fromColor?: string;
  toColor?: string;
  content?: string;
  timestamp: number;
};

// Alias for backwards compatibility
export type HandoffItem = AgentDelegationItem;

// Agent work thread - tracks a specialist agent's complete work lifecycle
export type AgentWorkThread = {
  id: string;
  agentId: string;
  agentName: string;
  agentIcon?: string;
  agentColor?: string;
  input?: string;  // What Manager asked (from agent_tool_call content)
  status: "pending" | "working" | "complete" | "error";
  thinking: string;  // Accumulated thinking content
  toolCalls: Array<{ id: string; name: string; args?: string; result?: string; status: "pending" | "complete" }>;
  output?: string;  // Final result (from agent_tool_result content)
  timestamp: number;
  completedAt?: number;
};

export type ReasoningEffort = "low" | "medium" | "high";

export type MaxTurnsPreset = 10 | 25 | 50 | 100;

export type StageRun = {
  runId: string;
  stage: number;
  startedAt: number;
  completedAt?: number;
  durationMs?: number;
};

export type SessionTelemetry = {
  sessionStartedAt: number;
  stageRuns: StageRun[];
  totalToolCalls: number;
  totalApiCalls: number;
  totalErrors: number;
  wsReconnectCount: number;
  lastUserMessageAt?: number;
};

type AppState = {
  sessionId: string | null;
  stage: 1 | 2 | 3 | 4 | 5;
  reasoningEffort: ReasoningEffort;
  maxTurns: MaxTurnsPreset;  // Maximum conversation turns for multi-agent stages
  groupId: string | null;  // Graphiti KG namespace; null = use sessionId
  stageStatus: "idle" | "running" | "complete" | "error";
  activeRunId?: string;
  wsStatus: "connecting" | "open" | "reconnecting" | "closed" | "error";
  wsLastError?: string;
  wsLastMessageAt?: number;
  datasetContent: string;
  activeDatasetId: string | null;
  activeDatasetName: string | null;
  suggestedTasks: string[];
  suggestionsLoading: boolean;
  messages: ChatMessage[];
  thinking: ThinkingState | null;
  thinkingHistory: ThinkingHistoryItem[];
  agentDelegations: AgentDelegationItem[];  // Stage 4 agent delegation history (agents-as-tools)
  agentWorkThreads: AgentWorkThread[];  // Stage 4 agent work threads for tracking specialist work
  currentAgentName: string | null;  // Current active agent in Stage 4
  currentAgentIcon: string | null;
  currentAgentColor: string | null;
  logs: AgentLog[];
  statuses: Record<string, AgentStatus>;
  traces: AgentTrace[];
  showRawTraces: boolean;
  approvals: ApprovalRequest[];
  agentPanelOpen: boolean;
  telemetry: SessionTelemetry;
  // Team selection (Stage 4 multi-agent)
  agentPool: AgentPoolItem[];
  selectedAgentIds: string[];
  teamModalOpen: boolean;
  setSessionId: (id: string) => void;
  setStage: (stage: 1 | 2 | 3 | 4 | 5) => void;
  setReasoningEffort: (effort: ReasoningEffort) => void;
  setMaxTurns: (turns: MaxTurnsPreset) => void;
  setGroupId: (id: string | null) => void;
  setStageStatus: (status: AppState["stageStatus"]) => void;
  setActiveRun: (runId: string | undefined) => void;
  setWsStatus: (status: AppState["wsStatus"], err?: string) => void;
  touchWsMessage: () => void;
  setDataset: (content: string, id?: string, name?: string) => void;
  setSuggestedTasks: (tasks: string[]) => void;
  setSuggestionsLoading: (loading: boolean) => void;
  resetSession: () => void;
  addMessage: (msg: ChatMessage) => void;
  upsertMessage: (msg: ChatMessage) => void;
  appendToMessage: (id: string, delta: string, fallbackSender?: ChatMessage["sender"]) => void;
  startThinking: (id: string) => void;
  appendToThinking: (id: string, delta: string) => void;
  endThinking: (id: string) => void;
  clearThinking: () => void;
  addLog: (log: AgentLog) => void;
  upsertLog: (log: AgentLog) => void;
  appendToLog: (id: string, delta: string, fallback?: Omit<AgentLog, "id" | "summary" | "timestamp">) => void;
  upsertStatus: (status: AgentStatus) => void;
  addTrace: (trace: AgentTrace) => void;
  setShowRawTraces: (next: boolean) => void;
  upsertApproval: (req: ApprovalRequest) => void;
  setAgentPanelOpen: (open: boolean) => void;
  toggleAgentPanel: () => void;
  // Telemetry actions
  startStageRun: (runId: string, stage: number) => void;
  completeStageRun: (runId: string) => void;
  incrementToolCalls: (count?: number) => void;
  incrementApiCalls: (count?: number) => void;
  incrementErrors: (count?: number) => void;
  incrementWsReconnects: () => void;
  touchUserMessage: () => void;
  resetTelemetry: () => void;
  removeStageRuns: (indices: number[]) => void;
  // Team selection actions
  setAgentPool: (agents: AgentPoolItem[]) => void;
  setSelectedAgentIds: (ids: string[]) => void;
  toggleAgentSelection: (agentId: string) => void;
  setTeamModalOpen: (open: boolean) => void;
  // Agent delegation tracking (Stage 4 agents-as-tools)
  addAgentDelegation: (delegation: AgentDelegationItem) => void;
  addHandoff: (handoff: HandoffItem) => void;  // Alias for backwards compatibility
  setCurrentAgent: (name: string | null, icon?: string | null, color?: string | null) => void;
  clearAgentDelegations: () => void;
  // Agent work thread tracking (Stage 4 agent work lifecycle)
  addWorkThread: (thread: AgentWorkThread) => void;
  updateWorkThread: (id: string, updates: Partial<AgentWorkThread>) => void;
  appendToWorkThreadThinking: (agentName: string, delta: string) => void;
  addToolCallToWorkThread: (agentName: string, toolCall: { id: string; name: string; args?: string }) => void;
  updateToolCallResult: (agentName: string, toolId: string, result: string) => void;
  completeWorkThread: (agentName: string, output?: string) => void;
  clearWorkThreads: () => void;
};

export const useAppStore = create<AppState>((set) => ({
  sessionId: null,
  stage: 1,
  reasoningEffort: "medium",
  maxTurns: 25,
  groupId: null,
  stageStatus: "idle",
  activeRunId: undefined,
  wsStatus: "connecting",
  wsLastError: undefined,
  wsLastMessageAt: undefined,
  datasetContent: "",
  activeDatasetId: null,
  activeDatasetName: null,
  suggestedTasks: [],
  suggestionsLoading: false,
  messages: [],
  thinking: null,
  thinkingHistory: [],
  agentDelegations: [],
  agentWorkThreads: [],
  currentAgentName: null,
  currentAgentIcon: null,
  currentAgentColor: null,
  logs: [],
  statuses: {},
  traces: [],
  showRawTraces: false,
  approvals: [],
  agentPanelOpen: true,
  telemetry: {
    sessionStartedAt: Date.now(),
    stageRuns: [],
    totalToolCalls: 0,
    totalApiCalls: 0,
    totalErrors: 0,
    wsReconnectCount: 0,
    lastUserMessageAt: undefined,
  },
  // Team selection initial state - manager is always selected by default
  agentPool: [],
  selectedAgentIds: ["manager"],
  teamModalOpen: false,
  setSessionId: (id) => set({ sessionId: id }),
  setStage: (stage) => set({ stage }),
  setReasoningEffort: (effort) => set({ reasoningEffort: effort }),
  setMaxTurns: (turns) => set({ maxTurns: turns }),
  setGroupId: (id) => set({ groupId: id }),
  setStageStatus: (status) => set({ stageStatus: status }),
  setActiveRun: (runId) => set({ activeRunId: runId }),
  setWsStatus: (status, err) =>
    set(() => ({
      wsStatus: status,
      wsLastError: err,
    })),
  touchWsMessage: () => set({ wsLastMessageAt: Date.now() }),
  setDataset: (content, id, name) =>
    set({ datasetContent: content, activeDatasetId: id ?? null, activeDatasetName: name ?? null }),
  setSuggestedTasks: (tasks) => set({ suggestedTasks: tasks, suggestionsLoading: false }),
  setSuggestionsLoading: (loading) => set({ suggestionsLoading: loading }),
  resetSession: () =>
    set({
      sessionId: null,
      groupId: null,
      stageStatus: "idle",
      activeRunId: undefined,
      wsStatus: "connecting",
      wsLastError: undefined,
      wsLastMessageAt: undefined,
      suggestedTasks: [],
      messages: [],
      thinking: null,
      thinkingHistory: [],
      agentDelegations: [],
      agentWorkThreads: [],
      currentAgentName: null,
      currentAgentIcon: null,
      currentAgentColor: null,
      logs: [],
      statuses: {},
      traces: [],
      approvals: [],
      telemetry: {
        sessionStartedAt: Date.now(),
        stageRuns: [],
        totalToolCalls: 0,
        totalApiCalls: 0,
        totalErrors: 0,
        wsReconnectCount: 0,
        lastUserMessageAt: undefined,
      },
    }),
  addMessage: (msg) => set((state) => ({ messages: [...state.messages, msg] })),
  upsertMessage: (msg) =>
    set((state) => {
      const idx = state.messages.findIndex((m) => m.id === msg.id);
      if (idx === -1) return { messages: [...state.messages, msg] };
      const next = state.messages.slice();
      next[idx] = { ...next[idx], ...msg };
      return { messages: next };
    }),
  appendToMessage: (id, delta, fallbackSender = "assistant") =>
    set((state) => {
      const idx = state.messages.findIndex((m) => m.id === id);
      if (idx === -1) {
        return {
          messages: [
            ...state.messages,
            { id, sender: fallbackSender, content: delta, timestamp: Date.now() },
          ],
        };
      }
      const next = state.messages.slice();
      next[idx] = { ...next[idx], content: (next[idx].content ?? "") + delta };
      return { messages: next };
    }),
  startThinking: (id) =>
    set(() => ({
      // If there's an existing thinking session with different ID, clear it
      // We only keep one thinking session at a time
      thinking: { id, content: "", isActive: true, timestamp: Date.now() },
    })),
  appendToThinking: (id, delta) =>
    set((state) => {
      // If no thinking exists, create new
      if (!state.thinking) {
        return { thinking: { id, content: delta, isActive: true, timestamp: Date.now() } };
      }
      // If same ID, append to existing content
      if (state.thinking.id === id) {
        return {
          thinking: { ...state.thinking, content: state.thinking.content + delta },
        };
      }
      // Different ID - start fresh (new thinking session)
      return {
        thinking: { id, content: delta, isActive: true, timestamp: Date.now() },
      };
    }),
  endThinking: (_id) =>
    set((state) => {
      // If no active thinking or empty content, do nothing
      if (!state.thinking || !state.thinking.content) return {};
      // Save to history and clear current thinking
      // Use a combination of timestamp and random suffix for unique keys
      const historyItem: ThinkingHistoryItem = {
        id: `thinking-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        content: state.thinking.content,
        timestamp: state.thinking.timestamp,
      };
      return { 
        thinking: null,
        thinkingHistory: [...state.thinkingHistory, historyItem],
      };
    }),
  clearThinking: () => set({ thinking: null }),
  addLog: (log) => set((state) => ({ logs: [...state.logs, log] })),
  upsertLog: (log) =>
    set((state) => {
      const idx = state.logs.findIndex((l) => l.id === log.id);
      if (idx === -1) return { logs: [...state.logs, log] };
      const next = state.logs.slice();
      next[idx] = { ...next[idx], ...log };
      return { logs: next };
    }),
  appendToLog: (id, delta, fallback) =>
    set((state) => {
      const idx = state.logs.findIndex((l) => l.id === id);
      if (idx === -1) {
        return {
          logs: [
            ...state.logs,
            {
              id,
              agent: fallback?.agent ?? "agent",
              action: fallback?.action ?? "log",
              summary: delta,
              timestamp: Date.now(),
              stage: fallback?.stage,
              runId: fallback?.runId,
              ts: fallback?.ts,
            },
          ],
        };
      }
      const next = state.logs.slice();
      next[idx] = { ...next[idx], summary: (next[idx].summary ?? "") + delta };
      return { logs: next };
    }),
  upsertStatus: (status) =>
    set((state) => ({
      statuses: {
        ...state.statuses,
        [status.agent]: {
          ...state.statuses[status.agent],
          ...status,
        },
      },
    })),
  addTrace: (trace) =>
    set((state) => ({
      traces: [trace, ...state.traces].slice(0, 200), // keep recent traces bounded
    })),
  setShowRawTraces: (next) => set({ showRawTraces: next }),
  upsertApproval: (req) =>
    set((state) => {
      const existing = state.approvals.find((a) => a.id === req.id);
      if (existing) {
        return {
          approvals: state.approvals.map((a) => (a.id === req.id ? { ...a, ...req } : a)),
        };
      }
      return { approvals: [...state.approvals, req] };
    }),
  setAgentPanelOpen: (open) => set({ agentPanelOpen: open }),
  toggleAgentPanel: () => set((state) => ({ agentPanelOpen: !state.agentPanelOpen })),
  // Telemetry actions
  startStageRun: (runId, stage) =>
    set((state) => ({
      telemetry: {
        ...state.telemetry,
        stageRuns: [
          ...state.telemetry.stageRuns,
          { runId, stage, startedAt: Date.now() },
        ],
      },
    })),
  completeStageRun: (runId) =>
    set((state) => {
      const runs = state.telemetry.stageRuns.map((run) =>
        run.runId === runId
          ? {
              ...run,
              completedAt: Date.now(),
              durationMs: Date.now() - run.startedAt,
            }
          : run
      );
      return { telemetry: { ...state.telemetry, stageRuns: runs } };
    }),
  incrementToolCalls: (count = 1) =>
    set((state) => ({
      telemetry: {
        ...state.telemetry,
        totalToolCalls: state.telemetry.totalToolCalls + count,
      },
    })),
  incrementApiCalls: (count = 1) =>
    set((state) => ({
      telemetry: {
        ...state.telemetry,
        totalApiCalls: state.telemetry.totalApiCalls + count,
      },
    })),
  incrementErrors: (count = 1) =>
    set((state) => ({
      telemetry: {
        ...state.telemetry,
        totalErrors: state.telemetry.totalErrors + count,
      },
    })),
  incrementWsReconnects: () =>
    set((state) => ({
      telemetry: {
        ...state.telemetry,
        wsReconnectCount: state.telemetry.wsReconnectCount + 1,
      },
    })),
  touchUserMessage: () =>
    set((state) => ({
      telemetry: {
        ...state.telemetry,
        lastUserMessageAt: Date.now(),
      },
    })),
  resetTelemetry: () =>
    set(() => ({
      telemetry: {
        sessionStartedAt: Date.now(),
        stageRuns: [],
        totalToolCalls: 0,
        totalApiCalls: 0,
        totalErrors: 0,
        wsReconnectCount: 0,
        lastUserMessageAt: undefined,
      },
    })),
  removeStageRuns: (indices: number[]) =>
    set((state) => ({
      telemetry: {
        ...state.telemetry,
        stageRuns: state.telemetry.stageRuns.filter((_, i) => !indices.includes(i)),
      },
    })),
  // Team selection actions
  setAgentPool: (agents) => set({ agentPool: agents }),
  setSelectedAgentIds: (ids) => set({ selectedAgentIds: ids }),
  toggleAgentSelection: (agentId) =>
    set((state) => {
      // Manager cannot be unselected
      if (agentId === "manager") {
        // If trying to toggle manager and it's already selected, do nothing
        if (state.selectedAgentIds.includes("manager")) {
          return state;
        }
        // If manager wasn't selected (shouldn't happen), add it
        return { selectedAgentIds: [...state.selectedAgentIds, "manager"] };
      }
      
      const isSelected = state.selectedAgentIds.includes(agentId);
      if (isSelected) {
        return { selectedAgentIds: state.selectedAgentIds.filter((id) => id !== agentId) };
      } else {
        return { selectedAgentIds: [...state.selectedAgentIds, agentId] };
      }
    }),
  setTeamModalOpen: (open) => set({ teamModalOpen: open }),
  // Agent delegation tracking (Stage 4 agents-as-tools)
  addAgentDelegation: (delegation) =>
    set((state) => ({
      agentDelegations: [...state.agentDelegations, delegation],
    })),
  // Alias for backwards compatibility
  addHandoff: (handoff) =>
    set((state) => ({
      agentDelegations: [...state.agentDelegations, handoff],
    })),
  setCurrentAgent: (name, icon = null, color = null) =>
    set({
      currentAgentName: name,
      currentAgentIcon: icon,
      currentAgentColor: color,
    }),
  clearAgentDelegations: () =>
    set({
      agentDelegations: [],
      currentAgentName: null,
      currentAgentIcon: null,
      currentAgentColor: null,
    }),
  // Agent work thread tracking (Stage 4 agent work lifecycle)
  addWorkThread: (thread) =>
    set((state) => ({
      agentWorkThreads: [...state.agentWorkThreads, thread],
    })),
  updateWorkThread: (id, updates) =>
    set((state) => ({
      agentWorkThreads: state.agentWorkThreads.map((t) =>
        t.id === id ? { ...t, ...updates } : t
      ),
    })),
  appendToWorkThreadThinking: (agentName, delta) =>
    set((state) => {
      // Find the most recent working thread for this agent
      const threads = [...state.agentWorkThreads];
      for (let i = threads.length - 1; i >= 0; i--) {
        if (threads[i].agentName === agentName && threads[i].status === "working") {
          threads[i] = { ...threads[i], thinking: threads[i].thinking + delta };
          return { agentWorkThreads: threads };
        }
      }
      return state;
    }),
  addToolCallToWorkThread: (agentName, toolCall) =>
    set((state) => {
      const threads = [...state.agentWorkThreads];
      for (let i = threads.length - 1; i >= 0; i--) {
        if (threads[i].agentName === agentName && threads[i].status === "working") {
          threads[i] = {
            ...threads[i],
            toolCalls: [...threads[i].toolCalls, { ...toolCall, status: "pending" }],
          };
          return { agentWorkThreads: threads };
        }
      }
      return state;
    }),
  updateToolCallResult: (agentName, toolNameOrId, result) =>
    set((state) => {
      const threads = [...state.agentWorkThreads];
      for (let i = threads.length - 1; i >= 0; i--) {
        if (threads[i].agentName === agentName && threads[i].status === "working") {
          // Find the most recent pending tool call that matches by ID or name
          const toolCalls = [...threads[i].toolCalls];
          let foundIdx = -1;
          
          // First try to match by ID
          foundIdx = toolCalls.findIndex(tc => tc.id === toolNameOrId && tc.status === "pending");
          
          // If not found by ID, try matching by name (most recent pending)
          if (foundIdx === -1) {
            for (let j = toolCalls.length - 1; j >= 0; j--) {
              if (toolCalls[j].name === toolNameOrId && toolCalls[j].status === "pending") {
                foundIdx = j;
                break;
              }
              // Also match partial name (e.g., "code_interpreter" matches "code_interpreter")
              if (toolCalls[j].status === "pending" && 
                  (toolCalls[j].name.includes(toolNameOrId) || toolNameOrId.includes(toolCalls[j].name))) {
                foundIdx = j;
                break;
              }
            }
          }
          
          // If still not found, update the most recent pending tool call
          if (foundIdx === -1) {
            foundIdx = toolCalls.findIndex(tc => tc.status === "pending");
          }
          
          if (foundIdx !== -1) {
            toolCalls[foundIdx] = { ...toolCalls[foundIdx], result, status: "complete" as const };
            threads[i] = { ...threads[i], toolCalls };
            return { agentWorkThreads: threads };
          }
        }
      }
      return state;
    }),
  completeWorkThread: (agentName, output) =>
    set((state) => {
      const threads = [...state.agentWorkThreads];
      for (let i = threads.length - 1; i >= 0; i--) {
        if (threads[i].agentName === agentName && threads[i].status === "working") {
          threads[i] = {
            ...threads[i],
            status: "complete",
            output,
            completedAt: Date.now(),
          };
          return { agentWorkThreads: threads };
        }
      }
      return state;
    }),
  clearWorkThreads: () =>
    set({
      agentWorkThreads: [],
    }),
}));


