import { useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "motion/react";
import { API_BASE_URL } from "../../utils/api";

type FileData = {
  type: "image" | "pdf" | "file";
  data?: string;
  mimeType?: string;
  filename?: string;
  downloadUrl?: string;
  sizeBytes?: number;
};

type Props = {
  isOpen: boolean;
  onClose: () => void;
  file: FileData | null;
};

// Close icon
const CloseIcon = () => (
  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
  </svg>
);

// Download icon
const DownloadIcon = () => (
  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
  </svg>
);

// External link icon
const ExternalLinkIcon = () => (
  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
  </svg>
);

// Format file size
const formatFileSize = (bytes?: number): string => {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

// Modal content component (separated for portal rendering)
const ModalContent = ({ isOpen, onClose, file }: Props) => {
  // Handle escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    if (isOpen) {
      document.addEventListener("keydown", handleEscape);
      document.body.style.overflow = "hidden";
    }
    return () => {
      document.removeEventListener("keydown", handleEscape);
      document.body.style.overflow = "";
    };
  }, [isOpen, onClose]);

  const getDownloadUrl = useCallback(() => {
    if (!file) return "";
    if (file.downloadUrl) {
      return `${API_BASE_URL}${file.downloadUrl}`;
    }
    if (file.data) {
      return `data:${file.mimeType || "application/octet-stream"};base64,${file.data}`;
    }
    return "";
  }, [file]);

  const getDataUrl = useCallback(() => {
    if (!file?.data) return "";
    return `data:${file.mimeType || "application/octet-stream"};base64,${file.data}`;
  }, [file]);

  if (!file) return null;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 flex items-center justify-center"
          style={{ zIndex: 99999 }}
          onClick={onClose}
        >
          {/* Backdrop */}
          <div className="absolute inset-0 bg-black/85 backdrop-blur-md" />

          {/* Modal content - 70% of viewport */}
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="relative flex flex-col bg-slate-900 rounded-2xl border border-slate-700/50 shadow-2xl overflow-hidden"
            style={{ 
              width: "85vw", 
              height: "85vh",
              zIndex: 100000,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex-shrink-0 flex items-center justify-between px-4 py-3 bg-slate-800/80 border-b border-slate-700/50">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex-shrink-0 w-8 h-8 rounded-lg bg-slate-700/50 flex items-center justify-center">
                  {file.type === "image" && (
                    <svg className="w-4 h-4 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                  )}
                  {file.type === "pdf" && (
                    <svg className="w-4 h-4 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                    </svg>
                  )}
                  {file.type === "file" && (
                    <svg className="w-4 h-4 text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-200 truncate">
                    {file.filename || "File Preview"}
                  </p>
                  {file.sizeBytes && (
                    <p className="text-xs text-slate-500">{formatFileSize(file.sizeBytes)}</p>
                  )}
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2">
                {/* Download button */}
                <a
                  href={getDownloadUrl()}
                  download={file.filename || "download"}
                  className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/30 transition-all"
                >
                  <DownloadIcon />
                  <span>Download</span>
                </a>

                {/* Open in new tab (for PDFs) */}
                {file.type === "pdf" && file.data && (
                  <a
                    href={getDataUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium rounded-lg bg-slate-700/50 text-slate-300 border border-slate-600/50 hover:bg-slate-700 transition-all"
                  >
                    <ExternalLinkIcon />
                    <span>Open</span>
                  </a>
                )}

                {/* Close button */}
                <button
                  onClick={onClose}
                  className="p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-700/50 transition-all"
                >
                  <CloseIcon />
                </button>
              </div>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-4 flex items-center justify-center bg-slate-950/50 scrollbar-chat-hover">
              {/* Image preview */}
              {file.type === "image" && file.data && (
                <img
                  src={getDataUrl()}
                  alt={file.filename || "Image preview"}
                  className="max-w-full max-h-full object-contain rounded-lg shadow-2xl"
                />
              )}

              {/* PDF preview */}
              {file.type === "pdf" && file.data && (
                <iframe
                  src={getDataUrl()}
                  title={file.filename || "PDF preview"}
                  className="w-full h-full rounded-lg border border-slate-700/50"
                />
              )}

              {/* CSV/Text preview */}
              {file.type === "file" && file.data && (
                <div className="w-full h-full overflow-auto">
                  {(file.mimeType === "text/csv" || file.filename?.endsWith(".csv")) ? (
                    <CsvPreview data={file.data} />
                  ) : (file.mimeType?.startsWith("text/") || file.mimeType === "application/json") ? (
                    <pre className="p-4 bg-slate-800/50 rounded-lg text-sm text-slate-300 font-mono whitespace-pre-wrap">
                      {atob(file.data)}
                    </pre>
                  ) : (
                    <div className="flex flex-col items-center justify-center h-full gap-4 text-slate-400">
                      <svg className="w-16 h-16 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                      <p className="text-lg font-medium">Preview not available</p>
                      <p className="text-sm">Download the file to view its contents</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

// CSV Preview component
const CsvPreview = ({ data }: { data: string }) => {
  try {
    const csvText = atob(data);
    const lines = csvText.split("\n").filter(line => line.trim());
    const headers = lines[0]?.split(",").map(h => h.trim().replace(/^"|"$/g, "")) || [];
    const rows = lines.slice(1, 101).map(line => {
      // Simple CSV parsing (handles basic cases)
      const values: string[] = [];
      let current = "";
      let inQuotes = false;
      for (const char of line) {
        if (char === '"') {
          inQuotes = !inQuotes;
        } else if (char === "," && !inQuotes) {
          values.push(current.trim().replace(/^"|"$/g, ""));
          current = "";
        } else {
          current += char;
        }
      }
      values.push(current.trim().replace(/^"|"$/g, ""));
      return values;
    });

    return (
      <div className="overflow-auto max-h-full">
        <table className="w-full text-sm border-collapse">
          <thead className="sticky top-0 bg-slate-800">
            <tr>
              {headers.map((header, i) => (
                <th
                  key={i}
                  className="px-3 py-2 text-left font-medium text-slate-300 border-b border-slate-700 whitespace-nowrap"
                >
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i} className="hover:bg-slate-800/50">
                {row.map((cell, j) => (
                  <td
                    key={j}
                    className="px-3 py-1.5 text-slate-400 border-b border-slate-800 whitespace-nowrap max-w-xs truncate"
                    title={cell}
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {lines.length > 101 && (
          <p className="px-3 py-2 text-xs text-slate-500 text-center">
            Showing first 100 rows of {lines.length - 1} total
          </p>
        )}
      </div>
    );
  } catch {
    return (
      <div className="flex items-center justify-center h-full text-slate-400">
        <p>Could not parse CSV data</p>
      </div>
    );
  }
};

// Export the portal-wrapped modal
export const FilePreviewModal = ({ isOpen, onClose, file }: Props) => {
  // Only render if we're in a browser environment
  if (typeof document === "undefined") return null;
  
  // Use portal to render at document body level, escaping any parent overflow constraints
  return createPortal(
    <ModalContent isOpen={isOpen} onClose={onClose} file={file} />,
    document.body
  );
};

