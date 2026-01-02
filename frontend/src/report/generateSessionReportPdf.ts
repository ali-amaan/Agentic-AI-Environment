/**
 * PDF Generation Utility
 *
 * Provides functions to generate and download session report PDFs
 * using the React-PDF template.
 */

import { pdf } from "@react-pdf/renderer";
import React from "react";
import { SessionReportPdf } from "./SessionReportPdf";
import type { SessionSnapshotV1 } from "../types/sessionExport";
import { buildSessionSnapshot, type BuildSnapshotOptions } from "../utils/sessionExport";

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export interface GeneratePdfOptions extends BuildSnapshotOptions {
  /** Filename for the downloaded PDF (without extension) */
  filename?: string;
  /** Whether to open the PDF in a new tab instead of downloading */
  openInNewTab?: boolean;
}

export interface GeneratePdfResult {
  success: boolean;
  error?: string;
  blob?: Blob;
  url?: string;
}

// -----------------------------------------------------------------------------
// PDF Generation
// -----------------------------------------------------------------------------

/**
 * Generate a PDF blob from a session snapshot.
 */
export async function generatePdfFromSnapshot(
  snapshot: SessionSnapshotV1
): Promise<Blob> {
  const element = React.createElement(SessionReportPdf, { snapshot });
  const blob = await pdf(element).toBlob();
  return blob;
}

/**
 * Generate and download a PDF from the current session state.
 * This is the main entry point for PDF generation.
 */
export async function generateAndDownloadPdf(
  options: GeneratePdfOptions = {}
): Promise<GeneratePdfResult> {
  try {
    // Build the snapshot from current state + backend data
    const snapshot = await buildSessionSnapshot({
      includeFilePreviews: options.includeFilePreviews ?? true,
      textExcerptMaxLines: options.textExcerptMaxLines ?? 50,
      thumbnailMaxWidth: options.thumbnailMaxWidth ?? 400,
      includeGraphImage: options.includeGraphImage ?? false,
      graphNodeLimit: options.graphNodeLimit ?? 200,
      branding: options.branding,
      title: options.title,
    });

    // Generate PDF blob
    const blob = await generatePdfFromSnapshot(snapshot);

    // Create download URL
    const url = URL.createObjectURL(blob);

    // Generate filename
    const defaultFilename = `session-report-${snapshot.meta.sessionId.slice(0, 8)}-${formatDateForFilename(new Date())}`;
    const filename = options.filename ?? defaultFilename;

    if (options.openInNewTab) {
      // Open in new tab
      window.open(url, "_blank");
    } else {
      // Download the file
      downloadBlob(blob, `${filename}.pdf`);
    }

    return {
      success: true,
      blob,
      url,
    };
  } catch (error) {
    console.error("Failed to generate PDF:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Generate and download a PDF from an imported snapshot.
 */
export async function generatePdfFromImportedSnapshot(
  snapshot: SessionSnapshotV1,
  options: { filename?: string; openInNewTab?: boolean } = {}
): Promise<GeneratePdfResult> {
  try {
    const blob = await generatePdfFromSnapshot(snapshot);
    const url = URL.createObjectURL(blob);

    const defaultFilename = `session-report-${snapshot.meta.sessionId.slice(0, 8)}-${formatDateForFilename(new Date())}`;
    const filename = options.filename ?? defaultFilename;

    if (options.openInNewTab) {
      window.open(url, "_blank");
    } else {
      downloadBlob(blob, `${filename}.pdf`);
    }

    return {
      success: true,
      blob,
      url,
    };
  } catch (error) {
    console.error("Failed to generate PDF from snapshot:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

// -----------------------------------------------------------------------------
// Helper Functions
// -----------------------------------------------------------------------------

/**
 * Download a blob as a file.
 */
function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Format a date for use in filenames (YYYY-MM-DD-HHmmss).
 */
function formatDateForFilename(date: Date): string {
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}-${pad(
    date.getHours()
  )}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

// -----------------------------------------------------------------------------
// Progress Tracking (for UI feedback)
// -----------------------------------------------------------------------------

export type PdfGenerationStep =
  | "idle"
  | "building_snapshot"
  | "fetching_files"
  | "fetching_graph"
  | "generating_previews"
  | "rendering_pdf"
  | "complete"
  | "error";

export interface PdfGenerationProgress {
  step: PdfGenerationStep;
  message: string;
  progress: number; // 0-100
}

/**
 * Generate a PDF with progress tracking.
 * Returns an async generator that yields progress updates.
 */
export async function* generatePdfWithProgress(
  options: GeneratePdfOptions = {}
): AsyncGenerator<PdfGenerationProgress, GeneratePdfResult, unknown> {
  try {
    yield { step: "building_snapshot", message: "Building session snapshot...", progress: 10 };

    const snapshot = await buildSessionSnapshot({
      includeFilePreviews: options.includeFilePreviews ?? true,
      textExcerptMaxLines: options.textExcerptMaxLines ?? 50,
      thumbnailMaxWidth: options.thumbnailMaxWidth ?? 400,
      includeGraphImage: options.includeGraphImage ?? false,
      graphNodeLimit: options.graphNodeLimit ?? 200,
      branding: options.branding,
      title: options.title,
    });

    yield { step: "rendering_pdf", message: "Rendering PDF document...", progress: 70 };

    const blob = await generatePdfFromSnapshot(snapshot);
    const url = URL.createObjectURL(blob);

    yield { step: "complete", message: "PDF generated successfully!", progress: 100 };

    const defaultFilename = `session-report-${snapshot.meta.sessionId.slice(0, 8)}-${formatDateForFilename(new Date())}`;
    const filename = options.filename ?? defaultFilename;

    if (options.openInNewTab) {
      window.open(url, "_blank");
    } else {
      downloadBlob(blob, `${filename}.pdf`);
    }

    return {
      success: true,
      blob,
      url,
    };
  } catch (error) {
    yield {
      step: "error",
      message: error instanceof Error ? error.message : "Unknown error",
      progress: 0,
    };

    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

