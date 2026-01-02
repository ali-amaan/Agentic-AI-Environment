import { useMemo, useState } from "react";
import { motion } from "motion/react";
import type { ChatMessage } from "../../types";
import { API_BASE_URL } from "../../utils/api";
import { FilePreviewModal } from "./FilePreviewModal";
import { MarkdownRenderer } from "./MarkdownRenderer";

// File type detection and icons
const FileIcon = ({ type, className = "w-4 h-4" }: { type: string; className?: string }) => {
  if (type === "image") {
    return (
      <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
      </svg>
    );
  }
  if (type === "pdf") {
    return (
      <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
      </svg>
    );
  }
  if (type === "csv" || type === "xlsx") {
    return (
      <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7m0 10a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 00-2-2h-2a2 2 0 00-2 2" />
      </svg>
    );
  }
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
    </svg>
  );
};

// Download icon
const DownloadIcon = ({ className = "w-4 h-4" }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
  </svg>
);

// Format file size
const formatFileSize = (bytes?: number): string => {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

// Get file type from mime type or filename
const getFileType = (mimeType?: string, filename?: string): string => {
  if (mimeType?.startsWith("image/")) return "image";
  if (mimeType === "application/pdf") return "pdf";
  if (mimeType === "text/csv" || filename?.endsWith(".csv")) return "csv";
  if (mimeType?.includes("spreadsheet") || filename?.endsWith(".xlsx")) return "xlsx";
  return "file";
};

type ParsedContent = {
  type: "text" | "image" | "pdf" | "file";
  text?: string;
  data?: string;
  mimeType?: string;
  filename?: string;
  localId?: string;
  downloadUrl?: string;
  sizeBytes?: number;
} | null;

function parseContent(content: string): ParsedContent {
  if (!content) return null;

  try {
    const parsed = JSON.parse(content);
    
    // New format from Code Interpreter: { type, data, mime_type, filename, local_id, download_url }
    if (parsed.type === "image") {
      return {
        type: "image",
        data: parsed.data,
        mimeType: parsed.mime_type || "image/png",
        filename: parsed.filename,
        localId: parsed.local_id,
        downloadUrl: parsed.download_url,
      };
    }
    if (parsed.type === "pdf") {
      return {
        type: "pdf",
        data: parsed.data,
        mimeType: "application/pdf",
        filename: parsed.filename || "report.pdf",
        localId: parsed.local_id,
        downloadUrl: parsed.download_url,
      };
    }
    if (parsed.type === "file") {
      return {
        type: "file",
        data: parsed.data,
        mimeType: parsed.mime_type,
        filename: parsed.filename || "download",
        localId: parsed.local_id,
        downloadUrl: parsed.download_url,
        sizeBytes: parsed.size_bytes,
      };
    }

    // Old format compatibility: { image_base64, pdf_base64 }
    if (parsed.image_base64) {
      return {
        type: "image",
        data: parsed.image_base64,
        mimeType: "image/png",
        filename: parsed.title || "visualization.png",
      };
    }
    if (parsed.pdf_base64) {
      return {
        type: "pdf",
        data: parsed.pdf_base64,
        mimeType: "application/pdf",
        filename: parsed.title ? `${parsed.title}.pdf` : "report.pdf",
      };
    }

    // Not a special format, treat as text
    return null;
  } catch {
    // Not JSON, treat as plain text
    return null;
  }
}

// Preview/expand icon
const ExpandIcon = ({ className = "w-4 h-4" }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
  </svg>
);

export const MessageBubble = ({ message }: { message: ChatMessage }) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  
  const isUser = message.sender === "user";
  const isSystem = message.sender === "system";
  const alignment = isUser ? "justify-end" : "justify-start";
  
  const bubbleStyles = isSystem
    ? "bg-slate-800/50 border border-slate-700/50 text-slate-300"
    : isUser
      ? "bg-gradient-to-br from-emerald-500 to-emerald-600 text-white shadow-lg shadow-emerald-500/20"
      : "bg-slate-800 text-slate-100 border border-slate-700/30";
  
  const isTyping = !message.content && !isUser;

  // Check for inline file data first, then fall back to parsing content
  const inlineFileData = message.fileData;
  const parsed = useMemo(() => inlineFileData ? {
    type: inlineFileData.type,
    data: inlineFileData.data,
    mimeType: inlineFileData.mimeType,
    filename: inlineFileData.name,
  } : parseContent(message.content), [message.content, inlineFileData]);
  const isRichContent = parsed !== null;

  // Create file data for modal
  const modalFileData = useMemo(() => {
    if (!parsed) return null;
    return {
      type: parsed.type as "image" | "pdf" | "file",
      data: parsed.data,
      mimeType: parsed.mimeType,
      filename: parsed.filename,
      downloadUrl: parsed.downloadUrl,
      sizeBytes: parsed.sizeBytes,
    };
  }, [parsed]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className={`flex ${alignment}`}
    >
      <div className={`max-w-[85%] md:max-w-xl rounded-2xl px-4 py-2.5 ${bubbleStyles}`}>
        {/* Sender label */}
        <div className={`text-[10px] font-medium uppercase tracking-wider mb-1 ${
          isUser ? "text-white/70" : isSystem ? "text-slate-500" : "text-slate-400"
        }`}>
          {message.sender}
        </div>
        
        {/* Message content */}
        <div className="text-sm leading-relaxed break-words space-y-2">
          {isTyping ? (
            <span className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-current animate-bounce" style={{ animationDelay: "0ms" }} />
              <span className="w-1.5 h-1.5 rounded-full bg-current animate-bounce" style={{ animationDelay: "150ms" }} />
              <span className="w-1.5 h-1.5 rounded-full bg-current animate-bounce" style={{ animationDelay: "300ms" }} />
            </span>
          ) : isRichContent && parsed ? (
            <>
              {/* Image content */}
              {parsed.type === "image" && parsed.data && (
                <div className="space-y-3">
                  <div 
                    className="relative cursor-pointer group"
                    onClick={() => setIsModalOpen(true)}
                  >
                    <img
                      src={`data:${parsed.mimeType};base64,${parsed.data}`}
                      alt={parsed.filename || "Generated visualization"}
                      className="rounded-lg border border-slate-700/60 transition-all shadow-lg max-h-72 object-contain bg-slate-900/50 hover:border-emerald-500/50"
                    />
                    <div className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity rounded-lg">
                      <div className="flex items-center gap-2 px-3 py-2 bg-slate-900/90 rounded-lg text-sm text-slate-200 backdrop-blur-sm">
                        <ExpandIcon className="w-4 h-4" />
                        Click to expand
                      </div>
                    </div>
                  </div>
                  {/* Image info and download button */}
                  <div className="flex items-center justify-between gap-2 px-1">
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <FileIcon type="image" className="w-3.5 h-3.5" />
                      <span className="truncate max-w-[180px]">{parsed.filename || "visualization.png"}</span>
                    </div>
                    <a
                      href={parsed.downloadUrl ? `${API_BASE_URL}${parsed.downloadUrl}` : `data:${parsed.mimeType};base64,${parsed.data}`}
                      download={parsed.filename || "image.png"}
                      onClick={(e) => e.stopPropagation()}
                      className="p-1.5 text-emerald-400 hover:text-emerald-300 transition-colors"
                      title="Download"
                    >
                      <DownloadIcon className="w-4 h-4" />
                    </a>
                  </div>
                </div>
              )}

              {/* PDF content */}
              {parsed.type === "pdf" && parsed.data && (
                <div className="space-y-3">
                  <div 
                    className="p-4 rounded-lg bg-gradient-to-br from-red-500/10 to-orange-500/10 border border-red-500/20 cursor-pointer hover:border-red-400/40 transition-all"
                    onClick={() => setIsModalOpen(true)}
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 rounded-lg bg-red-500/20">
                        <FileIcon type="pdf" className="w-6 h-6 text-red-400" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-slate-200 truncate">
                          {parsed.filename || "report.pdf"}
                        </p>
                        <p className="text-xs text-slate-400">PDF Document • Click to preview</p>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 mt-2">
                    <button
                      onClick={() => setIsModalOpen(true)}
                      className="p-1.5 text-slate-400 hover:text-slate-200 transition-colors"
                      title="Preview PDF"
                    >
                      <ExpandIcon className="w-4 h-4" />
                    </button>
                    <a
                      href={parsed.downloadUrl ? `${API_BASE_URL}${parsed.downloadUrl}` : `data:application/pdf;base64,${parsed.data}`}
                      download={parsed.filename || "report.pdf"}
                      className="p-1.5 text-emerald-400 hover:text-emerald-300 transition-colors"
                      title="Download"
                    >
                      <DownloadIcon className="w-4 h-4" />
                    </a>
                  </div>
                </div>
              )}

              {/* Generic file content (CSV, JSON, etc.) */}
              {parsed.type === "file" && parsed.data && (
                <div 
                  className="flex items-center gap-3 p-3 rounded-lg bg-slate-700/40 border border-slate-600/40 cursor-pointer hover:bg-slate-700/60 hover:border-slate-500/50 transition-all group"
                  onClick={() => setIsModalOpen(true)}
                >
                  <div className="p-2 rounded-md bg-slate-600/50">
                    <FileIcon type={getFileType(parsed.mimeType, parsed.filename)} className="w-5 h-5 text-slate-300" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-200 truncate max-w-[180px]">
                      {parsed.filename || "download"}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {parsed.sizeBytes ? formatFileSize(parsed.sizeBytes) + " • " : ""}
                      Click to preview
                    </p>
                  </div>
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={(e) => { e.stopPropagation(); setIsModalOpen(true); }}
                      className="p-1.5 text-slate-400 hover:text-slate-200 transition-colors"
                      title="Preview"
                    >
                      <ExpandIcon className="w-4 h-4" />
                    </button>
                    <a
                      href={parsed.downloadUrl ? `${API_BASE_URL}${parsed.downloadUrl}` : `data:${parsed.mimeType || "application/octet-stream"};base64,${parsed.data}`}
                      download={parsed.filename || "download"}
                      onClick={(e) => e.stopPropagation()}
                      className="p-1.5 text-emerald-400 hover:text-emerald-300 transition-colors"
                      title="Download"
                    >
                      <DownloadIcon className="w-4 h-4" />
                    </a>
                  </div>
                </div>
              )}

              {/* File Preview Modal */}
              <FilePreviewModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                file={modalFileData}
              />
            </>
          ) : (
            // Rich markdown content for agent/system, plain text for user
            isUser ? (
              <div className="whitespace-pre-wrap">{message.content}</div>
            ) : (
              <MarkdownRenderer content={message.content} />
            )
          )}
        </div>
      </div>
    </motion.div>
  );
};
