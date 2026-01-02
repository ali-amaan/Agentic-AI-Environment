// Sender can be "user", "assistant", "system", or any agent name (for Stage 4 multi-agent)
export type Sender = string;

// Special sender values for styling
export const SENDER_USER = "user";
export const SENDER_ASSISTANT = "assistant";
export const SENDER_SYSTEM = "system";

export type WSMessage =
  | { type: "chat_message"; content: string; sender: Sender; message_id?: string }
  | { type: "chat_start"; sender: Sender; message_id: string }
  | { type: "chat_delta"; sender: Sender; message_id: string; delta: string }
  | { type: "chat_end"; sender: Sender; message_id: string }
  | { type: "agent_log"; agent: string; action: string; summary: string; stage?: number; run_id?: string; ts?: number }
  | { type: "agent_log_start"; log_id: string; agent: string; action: string; stage?: number; run_id?: string; ts?: number }
  | { type: "agent_log_delta"; log_id: string; agent: string; delta: string; stage?: number; run_id?: string; ts?: number }
  | { type: "agent_log_end"; log_id: string; agent: string; stage?: number; run_id?: string; ts?: number }
  | {
      type: "agent_status";
      agent: string;
      status: "idle" | "running" | "thinking" | "waiting_approval" | "waiting_user" | "done" | "error";
      label?: string;
      details?: string;
      stage?: number;
      run_id?: string;
      ts?: number;
    }
  | {
      type: "agent_trace";
      agent: string;
      trace_id: string;
      kind: "prompt" | "tool_call" | "tool_result" | "llm_delta_meta" | "error" | "decision" | "handoff" | string;
      title?: string;
      content?: string;
      meta?: Record<string, unknown>;
      stage?: number;
      run_id?: string;
      ts?: number;
    }
  | { type: "approval_request"; id: string; proposal: string; agent: string }
  | { type: "approval_response"; id: string; approved: boolean; instructions?: string }
  | { type: "clarification_request"; id: string; question: string }
  | { type: "clarification_response"; id: string; answer: string }
  | { type: "suggested_tasks"; tasks: string[] }
  | { type: "stage_complete"; report?: string; stage?: number; run_id?: string }
  | { type: "error"; message: string }
  | { type: "start_stage"; stage: number; task: string; reasoning_effort?: "low" | "medium" | "high"; group_id?: string; max_turns?: number }
  | { type: "set_team"; selected_agent_ids: string[] }
  | { type: "file_attachment"; sender: string; file_type: string; file_name: string; mime_type: string; file_data: string; stage?: number; run_id?: string; ts?: number };

// File attachment types for Code Interpreter generated files
export type FileAttachment = {
  type: "image" | "pdf" | "file";
  data: string;           // Base64 encoded content
  mime_type?: string;
  filename: string;
  local_id: string;       // Local storage ID for download
  download_url: string;   // Backend download endpoint
  size_bytes?: number;
};

// Inline file data for file attachments
export type InlineFileData = {
  type: "image" | "pdf" | "file";
  name: string;
  mimeType: string;
  data: string;  // Base64 encoded content
};

export type ChatMessage = {
  id: string;
  sender: Sender;
  content: string;
  timestamp: number;
  fileData?: InlineFileData;  // Optional file attachment
};

export type AgentLog = {
  id: string;
  agent: string;
  action: string;
  summary: string;
  timestamp: number;
  stage?: number;
  runId?: string;
  ts?: number;
};

export type AgentStatus = {
  agent: string;
  status: "idle" | "running" | "thinking" | "waiting_approval" | "waiting_user" | "done" | "error";
  label?: string;
  details?: string;
  stage?: number;
  runId?: string;
  ts?: number;
};

export type AgentTrace = {
  agent: string;
  traceId: string;
  kind: "prompt" | "tool_call" | "tool_result" | "llm_delta_meta" | "error" | "decision" | string;
  title?: string;
  content?: string;
  meta?: Record<string, unknown>;
  stage?: number;
  runId?: string;
  ts?: number;
};

export type DatasetMeta = {
  id: string;
  name: string;
  description: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
  createdAt: string;
  updatedAt: string;
  rowCount?: number;
  columnCount?: number;
  columns?: string[];
  openaiFileId?: string;
};

export type DatasetPreview = {
  metadata: DatasetMeta;
  columns: string[];
  rows: Record<string, unknown>[];
  rowCount: number;
  columnCount: number;
};

// Agent pool types for Stage 4 multi-agent team selection
export type AgentPoolItem = {
  id: string;
  display_name: string;
  role: string;
  personality: string;
  tools: string[];
  icon: string;
  color: string;
};

export type AgentPoolResponse = {
  agents: AgentPoolItem[];
  default_team_ids: string[];
};

export type TeamSelectionResponse = {
  selected_agent_ids: string[];
  updated_at: string | null;
};

