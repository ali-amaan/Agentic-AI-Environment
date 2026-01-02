/**
 * Session Export Schema v1
 * 
 * Defines a portable, durable snapshot format for session data that can be:
 * - Exported to JSON for archival/sharing
 * - Imported later to regenerate PDF reports
 * - Used by the PDF generator to render comprehensive session reports
 */

import type { ChatMessage, AgentLog, AgentStatus, AgentTrace } from "./index";
import type {
  ApprovalRequest,
  ThinkingState,
  ThinkingHistoryItem,
  ReasoningEffort,
  SessionTelemetry,
} from "../stores/appStore";
import type { GraphNode, GraphRelationship, SessionFile } from "../utils/api";

// -----------------------------------------------------------------------------
// Schema Version
// -----------------------------------------------------------------------------

export const SESSION_SNAPSHOT_SCHEMA_VERSION = "1.0.0";

// -----------------------------------------------------------------------------
// Metadata
// -----------------------------------------------------------------------------

export interface SessionSnapshotMeta {
  /** Schema version for forward compatibility */
  schemaVersion: string;
  /** ISO timestamp when the snapshot was created */
  exportedAt: string;
  /** Optional app version that created this snapshot */
  appVersion?: string;
  /** The session ID this snapshot was exported from */
  sessionId: string;
  /** Human-readable title (e.g., from chat title generation) */
  title?: string;
}

// -----------------------------------------------------------------------------
// Store State (mirrored from zustand)
// -----------------------------------------------------------------------------

export interface SessionSnapshotStoreState {
  /** Chat messages (user/assistant/system) */
  messages: ChatMessage[];
  /** Current active thinking state (if any) */
  thinking: ThinkingState | null;
  /** Completed thinking history */
  thinkingHistory: ThinkingHistoryItem[];
  /** Agent activity logs */
  logs: AgentLog[];
  /** Agent statuses by agent name */
  statuses: Record<string, AgentStatus>;
  /** Debug traces (prompts, tool calls, etc.) */
  traces: AgentTrace[];
  /** Approval requests and their status */
  approvals: ApprovalRequest[];
  /** Session telemetry and stats */
  telemetry: SessionTelemetry;
  /** Current stage number (1-5) */
  stage: 1 | 2 | 3 | 4 | 5;
  /** Reasoning effort setting */
  reasoningEffort: ReasoningEffort;
  /** Knowledge graph group ID */
  groupId: string | null;
  /** Dataset text content (may be truncated in snapshot) */
  datasetContent: string;
  /** Active dataset ID from data store */
  activeDatasetId: string | null;
  /** Active dataset name for display */
  activeDatasetName: string | null;
  /** Suggested follow-up tasks */
  suggestedTasks: string[];
}

// -----------------------------------------------------------------------------
// Backend Artifacts
// -----------------------------------------------------------------------------

export interface SessionSnapshotDataset {
  /** OpenAI file ID if uploaded */
  openaiFileId?: string;
  /** Full dataset text (may be large) */
  fullText?: string;
  /** Size in bytes */
  sizeBytes: number;
  /** Number of rows (if tabular) */
  rowCount?: number;
  /** Number of columns (if tabular) */
  columnCount?: number;
  /** Column names (if tabular) */
  columns?: string[];
}

export interface SessionSnapshotBackendArtifacts {
  /** Generated files from Code Interpreter */
  generatedFiles: SessionFile[];
  /** Dataset metadata and content */
  dataset: SessionSnapshotDataset;
}

// -----------------------------------------------------------------------------
// Graph Snapshot
// -----------------------------------------------------------------------------

export interface SessionSnapshotGraph {
  /** Knowledge graph nodes */
  nodes: GraphNode[];
  /** Knowledge graph relationships */
  relationships: GraphRelationship[];
  /** Node count (may differ from nodes.length if truncated) */
  nodeCount: number;
  /** Relationship count */
  relationshipCount: number;
  /** Whether this is a partial snapshot (truncated) */
  isPartial: boolean;
  /** Error message if graph fetch failed */
  error?: string;
}

// -----------------------------------------------------------------------------
// Renderables (precomputed for PDF)
// -----------------------------------------------------------------------------

export interface FilePreview {
  /** File local ID */
  localId: string;
  /** Filename */
  filename: string;
  /** MIME type */
  mimeType: string;
  /** File size in bytes */
  sizeBytes: number;
  /** Preview type */
  previewType: "image" | "text" | "csv" | "none";
  /** Base64 data URL for image previews */
  imageDataUrl?: string;
  /** Text excerpt for text/CSV previews */
  textExcerpt?: string;
  /** Number of lines in excerpt (if text) */
  excerptLines?: number;
  /** Total lines in file (if text) */
  totalLines?: number;
}

export interface SessionSnapshotRenderables {
  /** Knowledge graph rendered as image (data URL) */
  graphImageDataUrl?: string;
  /** File previews for embedding in PDF */
  filePreviews: FilePreview[];
}

// -----------------------------------------------------------------------------
// Branding & Legal
// -----------------------------------------------------------------------------

export interface SessionSnapshotBranding {
  /** Project/app name */
  projectName: string;
  /** Homepage URL */
  homepageUrl?: string;
  /** Logo as base64 data URL */
  logoDataUrl?: string;
  /** Copyright text */
  copyrightText: string;
  /** Disclaimer text */
  disclaimerText: string;
}

/** Default branding configuration */
export const DEFAULT_BRANDING: SessionSnapshotBranding = {
  projectName: "AI Workforce of the Future",
  homepageUrl: undefined,
  copyrightText: "© Ali Amaan · Aalto University IDBM Programme · Research in Progress",
  disclaimerText:
    "This report is generated as part of academic research at Aalto University School of Business. " +
    "The platform explores GraphRAG-enhanced multi-agent AI systems for qualitative organizational analysis. " +
    "Results are intended for research purposes only and should be independently verified before application. " +
    "All data processing follows ethical research guidelines.",
};

// -----------------------------------------------------------------------------
// Complete Snapshot
// -----------------------------------------------------------------------------

export interface SessionSnapshotV1 {
  /** Snapshot metadata */
  meta: SessionSnapshotMeta;
  /** Zustand store state */
  storeState: SessionSnapshotStoreState;
  /** Backend artifacts (files, dataset) */
  backendArtifacts: SessionSnapshotBackendArtifacts;
  /** Knowledge graph snapshot */
  graphSnapshot: SessionSnapshotGraph;
  /** Precomputed renderables for PDF */
  renderables: SessionSnapshotRenderables;
  /** Branding and legal text */
  branding: SessionSnapshotBranding;
}

// -----------------------------------------------------------------------------
// Validation
// -----------------------------------------------------------------------------

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * Validate a parsed JSON object against the SessionSnapshotV1 schema.
 * Performs lightweight runtime checks without a full schema library.
 */
export function validateSessionSnapshot(data: unknown): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!data || typeof data !== "object") {
    return { valid: false, errors: ["Snapshot must be an object"], warnings };
  }

  const snapshot = data as Record<string, unknown>;

  // Check required top-level keys
  const requiredKeys: (keyof SessionSnapshotV1)[] = [
    "meta",
    "storeState",
    "backendArtifacts",
    "graphSnapshot",
    "renderables",
    "branding",
  ];

  for (const key of requiredKeys) {
    if (!(key in snapshot)) {
      errors.push(`Missing required field: ${key}`);
    }
  }

  // Validate meta
  if (snapshot.meta && typeof snapshot.meta === "object") {
    const meta = snapshot.meta as Record<string, unknown>;
    if (!meta.schemaVersion) errors.push("meta.schemaVersion is required");
    if (!meta.exportedAt) errors.push("meta.exportedAt is required");
    if (!meta.sessionId) errors.push("meta.sessionId is required");

    // Check schema version compatibility
    if (meta.schemaVersion && meta.schemaVersion !== SESSION_SNAPSHOT_SCHEMA_VERSION) {
      warnings.push(
        `Schema version mismatch: expected ${SESSION_SNAPSHOT_SCHEMA_VERSION}, got ${meta.schemaVersion}`
      );
    }
  }

  // Validate storeState
  if (snapshot.storeState && typeof snapshot.storeState === "object") {
    const state = snapshot.storeState as Record<string, unknown>;
    if (!Array.isArray(state.messages)) errors.push("storeState.messages must be an array");
    if (!Array.isArray(state.logs)) errors.push("storeState.logs must be an array");
    if (!Array.isArray(state.traces)) errors.push("storeState.traces must be an array");
    if (!Array.isArray(state.thinkingHistory)) errors.push("storeState.thinkingHistory must be an array");
    if (!state.telemetry || typeof state.telemetry !== "object") {
      errors.push("storeState.telemetry is required");
    }
  }

  // Validate backendArtifacts
  if (snapshot.backendArtifacts && typeof snapshot.backendArtifacts === "object") {
    const artifacts = snapshot.backendArtifacts as Record<string, unknown>;
    if (!Array.isArray(artifacts.generatedFiles)) {
      errors.push("backendArtifacts.generatedFiles must be an array");
    }
    if (!artifacts.dataset || typeof artifacts.dataset !== "object") {
      errors.push("backendArtifacts.dataset is required");
    }
  }

  // Validate graphSnapshot
  if (snapshot.graphSnapshot && typeof snapshot.graphSnapshot === "object") {
    const graph = snapshot.graphSnapshot as Record<string, unknown>;
    if (!Array.isArray(graph.nodes)) errors.push("graphSnapshot.nodes must be an array");
    if (!Array.isArray(graph.relationships)) errors.push("graphSnapshot.relationships must be an array");
  }

  // Validate renderables
  if (snapshot.renderables && typeof snapshot.renderables === "object") {
    const renderables = snapshot.renderables as Record<string, unknown>;
    if (!Array.isArray(renderables.filePreviews)) {
      errors.push("renderables.filePreviews must be an array");
    }
  }

  // Validate branding
  if (snapshot.branding && typeof snapshot.branding === "object") {
    const branding = snapshot.branding as Record<string, unknown>;
    if (!branding.projectName) warnings.push("branding.projectName is recommended");
    if (!branding.copyrightText) warnings.push("branding.copyrightText is recommended");
    if (!branding.disclaimerText) warnings.push("branding.disclaimerText is recommended");
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * Parse and validate a snapshot JSON string.
 * Returns the validated snapshot or throws an error.
 */
export function parseSessionSnapshot(jsonString: string): SessionSnapshotV1 {
  let data: unknown;
  try {
    data = JSON.parse(jsonString);
  } catch (e) {
    throw new Error(`Invalid JSON: ${e instanceof Error ? e.message : String(e)}`);
  }

  const result = validateSessionSnapshot(data);
  if (!result.valid) {
    throw new Error(`Invalid snapshot: ${result.errors.join("; ")}`);
  }

  if (result.warnings.length > 0) {
    console.warn("Snapshot validation warnings:", result.warnings);
  }

  return data as SessionSnapshotV1;
}

/**
 * Type guard to check if an object is a valid SessionSnapshotV1.
 */
export function isSessionSnapshotV1(data: unknown): data is SessionSnapshotV1 {
  return validateSessionSnapshot(data).valid;
}

