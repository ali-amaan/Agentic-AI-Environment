/**
 * Session Export Utilities
 *
 * Provides functions to:
 * - Build a complete SessionSnapshotV1 from current state + backend data
 * - Export/download the snapshot as JSON
 * - Import/load a snapshot from JSON file
 * - Capture file previews for embedding in PDF
 */

import { useAppStore } from "../stores/appStore";
import {
  listSessionFiles,
  getGraphData,
  downloadSessionFile,
} from "./api";
import type {
  SessionSnapshotV1,
  SessionSnapshotMeta,
  SessionSnapshotStoreState,
  SessionSnapshotBackendArtifacts,
  SessionSnapshotGraph,
  SessionSnapshotRenderables,
  SessionSnapshotBranding,
  FilePreview,
} from "../types/sessionExport";
import {
  SESSION_SNAPSHOT_SCHEMA_VERSION,
  DEFAULT_BRANDING,
  parseSessionSnapshot,
} from "../types/sessionExport";

// -----------------------------------------------------------------------------
// Configuration
// -----------------------------------------------------------------------------

export interface BuildSnapshotOptions {
  /** Include file previews (thumbnails, text excerpts) */
  includeFilePreviews?: boolean;
  /** Maximum number of lines for text file excerpts */
  textExcerptMaxLines?: number;
  /** Maximum image thumbnail width (will be scaled proportionally) */
  thumbnailMaxWidth?: number;
  /** Include graph image capture (requires canvas access) */
  includeGraphImage?: boolean;
  /** Maximum number of graph nodes to include */
  graphNodeLimit?: number;
  /** Custom branding (uses defaults if not provided) */
  branding?: Partial<SessionSnapshotBranding>;
  /** Session title for the report */
  title?: string;
}

const DEFAULT_OPTIONS: Required<BuildSnapshotOptions> = {
  includeFilePreviews: true,
  textExcerptMaxLines: 50,
  thumbnailMaxWidth: 400,
  includeGraphImage: false, // Requires manual capture from UI
  graphNodeLimit: 200,
  branding: {},
  title: "Analysis Session Report",
};

// Size limits for safety
const SIZE_LIMITS = {
  /** Max dataset size to include in full (10MB) */
  maxDatasetBytes: 10 * 1024 * 1024,
  /** Max single file preview size (2MB) */
  maxFilePreviewBytes: 2 * 1024 * 1024,
  /** Max total snapshot size warning threshold (50MB) */
  snapshotWarningBytes: 50 * 1024 * 1024,
  /** Max messages to include */
  maxMessages: 500,
  /** Max logs to include */
  maxLogs: 500,
  /** Max traces to include */
  maxTraces: 200,
  /** Max thinking history items */
  maxThinkingHistory: 100,
};

// -----------------------------------------------------------------------------
// Snapshot Builder
// -----------------------------------------------------------------------------

/**
 * Build a complete session snapshot from current zustand state and backend data.
 */
export async function buildSessionSnapshot(
  options: BuildSnapshotOptions = {}
): Promise<SessionSnapshotV1> {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const state = useAppStore.getState();

  if (!state.sessionId) {
    throw new Error("No active session. Cannot build snapshot.");
  }

  // Build metadata
  const meta: SessionSnapshotMeta = {
    schemaVersion: SESSION_SNAPSHOT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    sessionId: state.sessionId,
    title: opts.title,
    appVersion: "1.0.0",
  };

  // Extract store state with size limits applied
  const storeState: SessionSnapshotStoreState = {
    messages: state.messages.slice(-SIZE_LIMITS.maxMessages),
    thinking: state.thinking,
    thinkingHistory: state.thinkingHistory.slice(-SIZE_LIMITS.maxThinkingHistory),
    logs: state.logs.slice(-SIZE_LIMITS.maxLogs),
    statuses: state.statuses,
    traces: state.traces.slice(0, SIZE_LIMITS.maxTraces),
    approvals: state.approvals,
    telemetry: state.telemetry,
    stage: state.stage,
    reasoningEffort: state.reasoningEffort,
    groupId: state.groupId,
    // Truncate dataset if too large
    datasetContent: truncateDataset(state.datasetContent, SIZE_LIMITS.maxDatasetBytes),
    activeDatasetId: state.activeDatasetId,
    activeDatasetName: state.activeDatasetName,
    suggestedTasks: state.suggestedTasks,
  };
  
  // Log if data was truncated
  if (state.messages.length > SIZE_LIMITS.maxMessages) {
    console.warn(`Snapshot: Truncated messages from ${state.messages.length} to ${SIZE_LIMITS.maxMessages}`);
  }
  if (state.logs.length > SIZE_LIMITS.maxLogs) {
    console.warn(`Snapshot: Truncated logs from ${state.logs.length} to ${SIZE_LIMITS.maxLogs}`);
  }

  // Fetch backend artifacts
  const backendArtifacts = await fetchBackendArtifacts(state.sessionId, state.datasetContent);

  // Fetch graph snapshot
  const graphSnapshot = await fetchGraphSnapshot(opts.graphNodeLimit);

  // Build renderables (file previews)
  const renderables = await buildRenderables(
    state.sessionId,
    backendArtifacts.generatedFiles,
    opts
  );

  // Merge branding with defaults
  const branding: SessionSnapshotBranding = {
    ...DEFAULT_BRANDING,
    ...opts.branding,
  };

  return {
    meta,
    storeState,
    backendArtifacts,
    graphSnapshot,
    renderables,
    branding,
  };
}

/**
 * Fetch backend artifacts (generated files + dataset info).
 */
async function fetchBackendArtifacts(
  sessionId: string,
  datasetContent: string
): Promise<SessionSnapshotBackendArtifacts> {
  // Fetch generated files list
  const generatedFiles = await listSessionFiles(sessionId);

  // Build dataset info
  const datasetInfo = {
    sizeBytes: new Blob([datasetContent]).size,
    fullText: datasetContent,
    // Try to parse row/column info from content
    ...parseDatasetMetrics(datasetContent),
  };

  return {
    generatedFiles,
    dataset: datasetInfo,
  };
}

/**
 * Parse basic metrics from dataset content (row count, column count, column names).
 */
function parseDatasetMetrics(content: string): {
  rowCount?: number;
  columnCount?: number;
  columns?: string[];
} {
  if (!content) return {};

  const lines = content.split("\n").filter((l) => l.trim());
  if (lines.length === 0) return {};

  // Assume first line is header
  const headerLine = lines[0];
  // Try to detect delimiter
  const delimiter = headerLine.includes("\t") ? "\t" : ",";
  const columns = headerLine.split(delimiter).map((c) => c.trim().replace(/^"|"$/g, ""));

  return {
    rowCount: lines.length - 1, // Exclude header
    columnCount: columns.length,
    columns,
  };
}

/**
 * Fetch knowledge graph snapshot.
 */
async function fetchGraphSnapshot(limit: number): Promise<SessionSnapshotGraph> {
  try {
    const data = await getGraphData(limit);

    if (data.error) {
      return {
        nodes: [],
        relationships: [],
        nodeCount: 0,
        relationshipCount: 0,
        isPartial: false,
        error: data.error,
      };
    }

    return {
      nodes: data.nodes,
      relationships: data.relationships,
      nodeCount: data.nodes.length,
      relationshipCount: data.relationships.length,
      isPartial: data.nodes.length >= limit,
    };
  } catch (error) {
    return {
      nodes: [],
      relationships: [],
      nodeCount: 0,
      relationshipCount: 0,
      isPartial: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Build renderables (file previews) for embedding in PDF.
 */
async function buildRenderables(
  sessionId: string,
  files: SessionSnapshotBackendArtifacts["generatedFiles"],
  opts: Required<BuildSnapshotOptions>
): Promise<SessionSnapshotRenderables> {
  const filePreviews: FilePreview[] = [];

  if (opts.includeFilePreviews) {
    for (const file of files) {
      try {
        const preview = await buildFilePreview(sessionId, file, opts);
        filePreviews.push(preview);
      } catch (error) {
        // Add a fallback preview on error
        filePreviews.push({
          localId: file.local_id,
          filename: file.filename,
          mimeType: file.mime_type,
          sizeBytes: file.size_bytes,
          previewType: "none",
        });
      }
    }
  } else {
    // Just add metadata without preview content
    for (const file of files) {
      filePreviews.push({
        localId: file.local_id,
        filename: file.filename,
        mimeType: file.mime_type,
        sizeBytes: file.size_bytes,
        previewType: "none",
      });
    }
  }

  return {
    filePreviews,
    // graphImageDataUrl will be set separately via setGraphImageInSnapshot
  };
}

/**
 * Build a preview for a single file.
 */
async function buildFilePreview(
  sessionId: string,
  file: { local_id: string; filename: string; mime_type: string; size_bytes: number },
  opts: Required<BuildSnapshotOptions>
): Promise<FilePreview> {
  const basePreview: FilePreview = {
    localId: file.local_id,
    filename: file.filename,
    mimeType: file.mime_type,
    sizeBytes: file.size_bytes,
    previewType: "none",
  };

  // Handle images (skip if too large)
  if (file.mime_type.startsWith("image/")) {
    if (file.size_bytes > SIZE_LIMITS.maxFilePreviewBytes) {
      console.warn(`Skipping preview for large image ${file.filename} (${formatFileSize(file.size_bytes)})`);
      return basePreview;
    }
    try {
      const blob = await downloadSessionFile(sessionId, file.local_id);
      if (blob) {
        const dataUrl = await blobToDataUrl(blob);
        // Optionally resize for smaller PDF
        const resizedDataUrl = await resizeImageDataUrl(dataUrl, opts.thumbnailMaxWidth);
        return {
          ...basePreview,
          previewType: "image",
          imageDataUrl: resizedDataUrl,
        };
      }
    } catch (error) {
      console.warn(`Failed to build image preview for ${file.filename}:`, error);
    }
    return basePreview;
  }

  // Handle text/CSV files
  if (
    file.mime_type.startsWith("text/") ||
    file.mime_type === "application/json" ||
    file.filename.endsWith(".csv") ||
    file.filename.endsWith(".json") ||
    file.filename.endsWith(".txt") ||
    file.filename.endsWith(".md")
  ) {
    try {
      const blob = await downloadSessionFile(sessionId, file.local_id);
      if (blob) {
        const text = await blob.text();
        const lines = text.split("\n");
        const excerptLines = Math.min(lines.length, opts.textExcerptMaxLines);
        const excerpt = lines.slice(0, excerptLines).join("\n");

        return {
          ...basePreview,
          previewType: file.mime_type === "text/csv" || file.filename.endsWith(".csv") ? "csv" : "text",
          textExcerpt: excerpt,
          excerptLines,
          totalLines: lines.length,
        };
      }
    } catch (error) {
      console.warn(`Failed to build text preview for ${file.filename}:`, error);
    }
    return basePreview;
  }

  // Other file types: no preview content
  return basePreview;
}

// -----------------------------------------------------------------------------
// Helper Functions
// -----------------------------------------------------------------------------

/**
 * Truncate dataset content if it exceeds the size limit.
 */
function truncateDataset(content: string, maxBytes: number): string {
  if (!content) return content;
  const bytes = new Blob([content]).size;
  if (bytes <= maxBytes) return content;
  
  // Truncate to approximately maxBytes (characters are roughly 1-2 bytes in UTF-8)
  const estimatedChars = Math.floor(maxBytes * 0.8);
  const truncated = content.slice(0, estimatedChars);
  const lines = truncated.split("\n");
  
  // Remove the last potentially incomplete line
  if (lines.length > 1) {
    lines.pop();
  }
  
  const result = lines.join("\n");
  console.warn(`Snapshot: Dataset truncated from ${bytes} bytes to ~${new Blob([result]).size} bytes`);
  return result + `\n\n[... Dataset truncated. Full size: ${formatFileSize(bytes)} ...]`;
}

/**
 * Convert a Blob to a base64 data URL.
 */
function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/**
 * Resize an image data URL to fit within maxWidth.
 */
async function resizeImageDataUrl(dataUrl: string, maxWidth: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      // Only resize if larger than maxWidth
      if (img.width <= maxWidth) {
        resolve(dataUrl);
        return;
      }

      const scale = maxWidth / img.width;
      const canvas = document.createElement("canvas");
      canvas.width = maxWidth;
      canvas.height = img.height * scale;

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(dataUrl); // Fallback to original
        return;
      }

      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = () => reject(new Error("Failed to load image for resizing"));
    img.src = dataUrl;
  });
}

/**
 * Set the graph image in a snapshot (called from UI after canvas capture).
 */
export function setGraphImageInSnapshot(
  snapshot: SessionSnapshotV1,
  graphImageDataUrl: string
): SessionSnapshotV1 {
  return {
    ...snapshot,
    renderables: {
      ...snapshot.renderables,
      graphImageDataUrl,
    },
  };
}

// -----------------------------------------------------------------------------
// Export / Import
// -----------------------------------------------------------------------------

/**
 * Download a snapshot as a JSON file.
 */
export function downloadSnapshotJson(snapshot: SessionSnapshotV1, filename?: string): void {
  const json = JSON.stringify(snapshot, null, 2);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);

  const defaultFilename = `session-snapshot-${snapshot.meta.sessionId.slice(0, 8)}-${formatDateForFilename(
    new Date()
  )}.json`;

  const a = document.createElement("a");
  a.href = url;
  a.download = filename ?? defaultFilename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Load and validate a snapshot from a JSON file.
 */
export async function loadSnapshotFromFile(file: File): Promise<SessionSnapshotV1> {
  const text = await file.text();
  return parseSessionSnapshot(text);
}


// -----------------------------------------------------------------------------
// Formatting Helpers
// -----------------------------------------------------------------------------

/**
 * Format a date for use in filenames (YYYY-MM-DD-HHmmss).
 */
function formatDateForFilename(date: Date): string {
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}-${pad(
    date.getHours()
  )}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

/**
 * Format a date for display in the report.
 */
export function formatDateForReport(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  });
}

/**
 * Format duration in milliseconds to human-readable string.
 */
export function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  const seconds = Math.floor(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${seconds % 60}s`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${minutes % 60}m`;
}

/**
 * Format file size to human-readable string.
 */
export function formatFileSize(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

// -----------------------------------------------------------------------------
// Graph Image Capture (to be called from UI)
// -----------------------------------------------------------------------------

/**
 * Capture the knowledge graph visualization as a data URL.
 * This should be called from the UI component that renders the graph.
 *
 * @param canvasElement - The canvas element from the graph visualizer
 * @returns Base64 data URL of the graph image
 */
export function captureGraphImage(canvasElement: HTMLCanvasElement): string {
  return canvasElement.toDataURL("image/png");
}

/**
 * Capture an element as an image using html2canvas.
 * Useful for capturing the graph container if direct canvas access isn't available.
 */
export async function captureElementAsImage(element: HTMLElement): Promise<string> {
  // Dynamic import to avoid bundling if not used
  const html2canvas = (await import("html2canvas")).default;
  const canvas = await html2canvas(element, {
    backgroundColor: "#ffffff", // Light theme background
    scale: 2, // Higher resolution
    logging: false,
  });
  return canvas.toDataURL("image/png");
}

