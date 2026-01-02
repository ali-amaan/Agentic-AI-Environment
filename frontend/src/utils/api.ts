import type { DatasetMeta, DatasetPreview, AgentPoolResponse, TeamSelectionResponse } from "../types";

const API_BASE = "http://localhost:8000";

// Export for use in components that need to build URLs
export const API_BASE_URL = API_BASE;

export const createSession = async (): Promise<string> => {
  const res = await fetch(`${API_BASE}/session/new`, { method: "POST" });
  const data = await res.json();
  return data.session_id ?? data.sessionId ?? data.sessionId;
};

export const deleteSession = async (sessionId: string): Promise<void> => {
  await fetch(`${API_BASE}/session/${sessionId}`, { method: "DELETE" });
};

export const resetSession = async (sessionId: string): Promise<void> => {
  await fetch(`${API_BASE}/session/${sessionId}/reset`, { method: "POST" });
};

export const uploadDataset = async (sessionId: string, content: string, openaiFileId?: string) => {
  await fetch(`${API_BASE}/session/${sessionId}/dataset`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content, openai_file_id: openaiFileId }),
  });
};

export const fetchSuggestedTasks = async (sessionId: string, stage?: number): Promise<string[]> => {
  const url = new URL(`${API_BASE}/session/${sessionId}/suggested_tasks`);
  if (stage !== undefined) {
    url.searchParams.set("stage", stage.toString());
  }
  const res = await fetch(url.toString());
  const data = await res.json();
  return data.tasks ?? [];
};

export const fetchChatTitle = async (sessionId: string, task: string): Promise<string> => {
  try {
    const res = await fetch(`${API_BASE}/session/${sessionId}/chat_title`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ task }),
    });
    if (!res.ok) {
      return "Analysis Session";
    }
    const data = await res.json();
    return data.title || "Analysis Session";
  } catch (error) {
    console.error("Error fetching chat title:", error);
    return "Analysis Session";
  }
};

export const API_WS_URL = "ws://localhost:8000/ws";

const toDatasetMeta = (raw: any): DatasetMeta => ({
  id: raw.id,
  name: raw.name,
  description: raw.description ?? "",
  filename: raw.filename,
  contentType: raw.content_type ?? raw.contentType,
  sizeBytes: raw.size_bytes ?? raw.sizeBytes ?? 0,
  createdAt: raw.created_at ?? raw.createdAt,
  updatedAt: raw.updated_at ?? raw.updatedAt ?? raw.created_at ?? raw.createdAt,
  rowCount: raw.row_count ?? raw.rowCount,
  columnCount: raw.column_count ?? raw.columnCount,
  columns: raw.columns,
  openaiFileId: raw.openai_file_id ?? raw.openaiFileId,
});

export const listDatasets = async (): Promise<DatasetMeta[]> => {
  const res = await fetch(`${API_BASE}/datasets`);
  const data = await res.json();
  return (data.datasets ?? []).map(toDatasetMeta);
};

export const uploadDatasetFile = async (file: File, opts?: { name?: string; description?: string }) => {
  const fd = new FormData();
  fd.append("file", file);
  if (opts?.name) fd.append("name", opts.name);
  if (opts?.description) fd.append("description", opts.description);
  const res = await fetch(`${API_BASE}/datasets`, {
    method: "POST",
    body: fd,
  });
  const data = await res.json();
  return toDatasetMeta(data.dataset);
};

export const deleteDataset = async (datasetId: string) => {
  await fetch(`${API_BASE}/datasets/${datasetId}`, { method: "DELETE" });
};

export const fetchDatasetPreview = async (datasetId: string): Promise<DatasetPreview> => {
  const res = await fetch(`${API_BASE}/datasets/${datasetId}/preview`);
  const data = await res.json();
  return {
    metadata: toDatasetMeta(data.metadata),
    columns: data.columns ?? [],
    rows: data.rows ?? [],
    rowCount: data.row_count ?? data.rowCount ?? 0,
    columnCount: data.column_count ?? data.columnCount ?? 0,
  };
};

export const fetchDatasetText = async (datasetId: string): Promise<string> => {
  const res = await fetch(`${API_BASE}/datasets/${datasetId}/text`);
  const data = await res.json();
  return data.content ?? "";
};

export const datasetDownloadUrl = (datasetId: string) => `${API_BASE}/datasets/${datasetId}/download`;

// -------------------------------
// Knowledge Graph API
// -------------------------------

export interface GraphStatusResponse {
  has_data: boolean;
  error: string | null;
}

export interface GraphNode {
  id: string;
  labels: string[];
  properties: Record<string, any>;
  caption: string;
}

export interface GraphRelationship {
  id: string;
  from: string;
  to: string;
  type: string;
  properties: Record<string, any>;
  caption: string;
}

export interface GraphDataResponse {
  nodes: GraphNode[];
  relationships: GraphRelationship[];
  error: string | null;
}

export const checkGraphStatus = async (): Promise<GraphStatusResponse> => {
  try {
    const res = await fetch(`${API_BASE}/api/graph/status`);
    if (!res.ok) {
      return { has_data: false, error: `HTTP ${res.status}` };
    }
    return await res.json();
  } catch (error) {
    return { has_data: false, error: String(error) };
  }
};

export const getGraphData = async (limit: number = 150): Promise<GraphDataResponse> => {
  try {
    const res = await fetch(`${API_BASE}/api/graph/data?limit=${limit}`);
    if (!res.ok) {
      return { nodes: [], relationships: [], error: `HTTP ${res.status}` };
    }
    return await res.json();
  } catch (error) {
    return { nodes: [], relationships: [], error: String(error) };
  }
};

export interface ClearGraphResponse {
  success: boolean;
  error: string | null;
}

export const clearGraph = async (): Promise<ClearGraphResponse> => {
  try {
    const res = await fetch(`${API_BASE}/api/graph/clear`, { method: "POST" });
    if (!res.ok) {
      return { success: false, error: `HTTP ${res.status}` };
    }
    return await res.json();
  } catch (error) {
    return { success: false, error: String(error) };
  }
};

export const uploadDatasetToOpenAI = async (datasetId: string): Promise<{ openai_file_id?: string; error?: string }> => {
  try {
    const res = await fetch(`${API_BASE}/datasets/${datasetId}/upload-to-openai`, { method: "POST" });
    return await res.json();
  } catch (error) {
    return { error: String(error) };
  }
};

// -------------------------------
// Session Files API
// -------------------------------

export interface SessionFile {
  local_id: string;
  filename: string;
  safe_filename: string;
  mime_type: string;
  size_bytes: number;
  original_file_id: string | null;
  container_id?: string;
  path: string;
}

export interface ListSessionFilesResponse {
  files: SessionFile[];
}

/**
 * List all generated files for a session
 */
export const listSessionFiles = async (sessionId: string): Promise<SessionFile[]> => {
  try {
    const res = await fetch(`${API_BASE}/session/${sessionId}/files`);
    if (!res.ok) {
      console.error(`Failed to list session files: HTTP ${res.status}`);
      return [];
    }
    const data: ListSessionFilesResponse = await res.json();
    return data.files ?? [];
  } catch (error) {
    console.error("Error listing session files:", error);
    return [];
  }
};

/**
 * Get metadata for a specific session file
 */
export const getSessionFileMeta = async (sessionId: string, fileId: string): Promise<SessionFile | null> => {
  try {
    const res = await fetch(`${API_BASE}/session/${sessionId}/files/${fileId}`);
    if (!res.ok) {
      return null;
    }
    return await res.json();
  } catch (error) {
    console.error("Error getting file metadata:", error);
    return null;
  }
};

/**
 * Get the download URL for a session file
 */
export const getSessionFileDownloadUrl = (sessionId: string, fileId: string): string => {
  return `${API_BASE}/session/${sessionId}/files/${fileId}/download`;
};

/**
 * Get the preview URL for a session file (same as download for most files)
 */
export const getSessionFilePreviewUrl = (sessionId: string, fileId: string): string => {
  return `${API_BASE}/session/${sessionId}/files/${fileId}/download`;
};

/**
 * Download a session file as a blob
 */
export const downloadSessionFile = async (sessionId: string, fileId: string): Promise<Blob | null> => {
  try {
    const res = await fetch(getSessionFileDownloadUrl(sessionId, fileId));
    if (!res.ok) {
      console.error(`Failed to download file: HTTP ${res.status}`);
      return null;
    }
    return await res.blob();
  } catch (error) {
    console.error("Error downloading file:", error);
    return null;
  }
};

/**
 * Helper to determine file type category from MIME type
 */
export const getFileTypeCategory = (mimeType: string, filename: string): "image" | "pdf" | "code" | "data" | "document" | "archive" | "other" => {
  // Check MIME type first
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType === "application/pdf") return "pdf";
  
  // Code files
  const codeExtensions = [".py", ".js", ".ts", ".java", ".cpp", ".c", ".cs", ".rb", ".php", ".sh", ".css", ".html"];
  const codeMimes = ["text/x-python", "text/javascript", "application/typescript", "text/x-java", "text/x-c++", "text/x-c", "text/x-csharp", "text/x-ruby", "text/x-php", "application/x-sh", "text/css", "text/html"];
  if (codeMimes.includes(mimeType) || codeExtensions.some(ext => filename.toLowerCase().endsWith(ext))) return "code";
  
  // Data files
  const dataMimes = ["text/csv", "application/json", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/xml"];
  const dataExtensions = [".csv", ".json", ".xlsx", ".xml"];
  if (dataMimes.includes(mimeType) || dataExtensions.some(ext => filename.toLowerCase().endsWith(ext))) return "data";
  
  // Document files
  const docMimes = ["application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "text/markdown", "text/plain", "application/vnd.openxmlformats-officedocument.presentationml.presentation"];
  const docExtensions = [".doc", ".docx", ".md", ".txt", ".pptx"];
  if (docMimes.includes(mimeType) || docExtensions.some(ext => filename.toLowerCase().endsWith(ext))) return "document";
  
  // Archive files
  const archiveMimes = ["application/zip", "application/x-tar", "application/octet-stream"];
  const archiveExtensions = [".zip", ".tar", ".pkl"];
  if (archiveMimes.includes(mimeType) || archiveExtensions.some(ext => filename.toLowerCase().endsWith(ext))) return "archive";
  
  return "other";
};

/**
 * Helper to format file size
 */
export const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
};

// -------------------------------
// Agent Pool API (Stage 4 Multi-Agent)
// -------------------------------

/**
 * Fetch the pool of available agents for team selection
 */
export const fetchAgentPool = async (): Promise<AgentPoolResponse> => {
  try {
    const res = await fetch(`${API_BASE}/api/agents/pool`);
    if (!res.ok) {
      console.error(`Failed to fetch agent pool: HTTP ${res.status}`);
      return { agents: [], default_team_ids: [] };
    }
    return await res.json();
  } catch (error) {
    console.error("Error fetching agent pool:", error);
    return { agents: [], default_team_ids: [] };
  }
};

/**
 * Get the team selection for a session
 */
export const fetchTeamSelection = async (sessionId: string): Promise<TeamSelectionResponse> => {
  try {
    const res = await fetch(`${API_BASE}/session/${sessionId}/team`);
    if (!res.ok) {
      console.error(`Failed to fetch team selection: HTTP ${res.status}`);
      return { selected_agent_ids: [], updated_at: null };
    }
    return await res.json();
  } catch (error) {
    console.error("Error fetching team selection:", error);
    return { selected_agent_ids: [], updated_at: null };
  }
};

/**
 * Save the team selection for a session (via REST API, not WebSocket)
 */
export const saveTeamSelection = async (sessionId: string, selectedAgentIds: string[]): Promise<boolean> => {
  try {
    const res = await fetch(`${API_BASE}/session/${sessionId}/team`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ selected_agent_ids: selectedAgentIds }),
    });
    return res.ok;
  } catch (error) {
    console.error("Error saving team selection:", error);
    return false;
  }
};

