import { useEffect, useState, useCallback, useMemo } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  IconX,
  IconRefresh,
  IconFolder,
  IconDownload,
  IconEye,
  IconSearch,
  IconFile,
  IconFileText,
  IconPhoto,
  IconFileTypePdf,
  IconFileCode,
  IconFileSpreadsheet,
  IconFileZip,
  IconPresentation,
} from "@tabler/icons-react";
import {
  listSessionFiles,
  getSessionFileDownloadUrl,
  downloadSessionFile,
  formatFileSize,
  getFileTypeCategory,
  type SessionFile,
} from "../../utils/api";

interface FilesModalProps {
  isOpen: boolean;
  onClose: () => void;
  sessionId: string;
}

type ViewMode = "grid" | "list";
type FilterCategory = "all" | "image" | "pdf" | "code" | "data" | "document" | "archive" | "other";

// File type icon component
const FileTypeIcon = ({ mimeType, filename, className = "w-8 h-8" }: { mimeType: string; filename: string; className?: string }) => {
  const category = getFileTypeCategory(mimeType, filename);
  
  switch (category) {
    case "image":
      return <IconPhoto className={`${className} text-emerald-400`} />;
    case "pdf":
      return <IconFileTypePdf className={`${className} text-red-400`} />;
    case "code":
      return <IconFileCode className={`${className} text-violet-400`} />;
    case "data":
      return <IconFileSpreadsheet className={`${className} text-blue-400`} />;
    case "document":
      if (filename.toLowerCase().endsWith(".pptx")) {
        return <IconPresentation className={`${className} text-orange-400`} />;
      }
      return <IconFileText className={`${className} text-amber-400`} />;
    case "archive":
      return <IconFileZip className={`${className} text-slate-400`} />;
    default:
      return <IconFile className={`${className} text-slate-400`} />;
  }
};

// File card component for grid view
const FileCard = ({
  file,
  sessionId,
  onPreview,
}: {
  file: SessionFile;
  sessionId: string;
  onPreview: (file: SessionFile) => void;
}) => {
  const category = getFileTypeCategory(file.mime_type, file.filename);
  const canPreview = ["image", "pdf", "code", "data", "document"].includes(category);

  const handleDownload = async () => {
    const url = getSessionFileDownloadUrl(sessionId, file.local_id);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="group relative bg-slate-800/50 border border-slate-700/50 rounded-xl p-4 hover:bg-slate-800 hover:border-slate-600/50 transition-all duration-200"
    >
      {/* Action buttons - positioned top right, visible on hover */}
      <div className="absolute top-2 right-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        {canPreview && (
          <button
            onClick={() => onPreview(file)}
            className="p-1.5 text-slate-400 hover:text-slate-200 transition-colors"
            title="Preview"
          >
            <IconEye className="w-4 h-4" />
          </button>
        )}
        <button
          onClick={handleDownload}
          className="p-1.5 text-emerald-400 hover:text-emerald-300 transition-colors"
          title="Download"
        >
          <IconDownload className="w-4 h-4" />
        </button>
      </div>

      {/* File icon */}
      <div className="flex justify-center mb-3">
        <div className="w-14 h-14 rounded-xl bg-slate-900/50 flex items-center justify-center">
          <FileTypeIcon mimeType={file.mime_type} filename={file.filename} className="w-8 h-8" />
        </div>
      </div>

      {/* File info */}
      <div className="text-center">
        <p className="text-sm font-medium text-slate-200 truncate" title={file.filename}>
          {file.filename}
        </p>
        <p className="text-xs text-slate-500 mt-1">{formatFileSize(file.size_bytes)}</p>
      </div>
    </motion.div>
  );
};

// File row component for list view
const FileRow = ({
  file,
  sessionId,
  onPreview,
}: {
  file: SessionFile;
  sessionId: string;
  onPreview: (file: SessionFile) => void;
}) => {
  const category = getFileTypeCategory(file.mime_type, file.filename);
  const canPreview = ["image", "pdf", "code", "data", "document"].includes(category);

  const handleDownload = async () => {
    const url = getSessionFileDownloadUrl(sessionId, file.local_id);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <motion.div
      initial={{ opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      className="group flex items-center gap-4 px-4 py-3 bg-slate-800/30 hover:bg-slate-800/60 border-b border-slate-700/30 transition-colors"
    >
      {/* Icon */}
      <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-slate-900/50 flex items-center justify-center">
        <FileTypeIcon mimeType={file.mime_type} filename={file.filename} className="w-5 h-5" />
      </div>

      {/* File info */}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-slate-200 truncate">{file.filename}</p>
        <p className="text-xs text-slate-500">{file.mime_type} • {formatFileSize(file.size_bytes)}</p>
      </div>

      {/* Actions */}
      <div className="flex-shrink-0 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        {canPreview && (
          <button
            onClick={() => onPreview(file)}
            className="p-2 text-slate-400 hover:text-slate-200 transition-colors"
            title="Preview"
          >
            <IconEye className="w-4 h-4" />
          </button>
        )}
        <button
          onClick={handleDownload}
          className="p-2 text-emerald-400 hover:text-emerald-300 transition-colors"
          title="Download"
        >
          <IconDownload className="w-4 h-4" />
        </button>
      </div>
    </motion.div>
  );
};

// Preview panel component
const PreviewPanel = ({
  file,
  sessionId,
  onClose,
}: {
  file: SessionFile;
  sessionId: string;
  onClose: () => void;
}) => {
  const [content, setContent] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const category = getFileTypeCategory(file.mime_type, file.filename);
  const downloadUrl = getSessionFileDownloadUrl(sessionId, file.local_id);

  useEffect(() => {
    const loadContent = async () => {
      setLoading(true);
      setError(null);
      try {
        const blob = await downloadSessionFile(sessionId, file.local_id);
        if (blob) {
          if (category === "image") {
            // For images, create object URL
            const url = URL.createObjectURL(blob);
            setContent(url);
          } else if (category === "code" || category === "data" || category === "document") {
            // For text files, read as text
            const text = await blob.text();
            setContent(text);
          } else if (category === "pdf") {
            const url = URL.createObjectURL(blob);
            setContent(url);
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load preview");
      } finally {
        setLoading(false);
      }
    };

    loadContent();
    return () => {
      // Clean up object URLs
      if (content && (category === "image" || category === "pdf")) {
        URL.revokeObjectURL(content);
      }
    };
  }, [file, sessionId, category]);

  const renderContent = () => {
    if (loading) {
      return (
        <div className="flex items-center justify-center h-full">
          <div className="w-10 h-10 border-4 border-slate-600 border-t-emerald-400 rounded-full animate-spin" />
        </div>
      );
    }

    if (error) {
      return (
        <div className="flex flex-col items-center justify-center h-full text-slate-400">
          <IconX className="w-12 h-12 mb-3 text-slate-600" />
          <p>Failed to load preview</p>
          <p className="text-sm text-slate-500 mt-1">{error}</p>
        </div>
      );
    }

    if (!content) {
      return (
        <div className="flex flex-col items-center justify-center h-full text-slate-400">
          <IconFile className="w-12 h-12 mb-3 text-slate-600" />
          <p>Preview not available</p>
        </div>
      );
    }

    switch (category) {
      case "image":
        return (
          <div className="flex items-center justify-center h-full p-4">
            <img
              src={content}
              alt={file.filename}
              className="max-w-full max-h-full object-contain rounded-lg"
            />
          </div>
        );

      case "pdf":
        return (
          <iframe
            src={content}
            title={file.filename}
            className="w-full h-full rounded-lg"
          />
        );

      case "code":
      case "data":
      case "document":
        if (file.filename.toLowerCase().endsWith(".csv")) {
          return <CsvPreview content={content} />;
        }
        return (
          <pre className="p-4 text-sm text-slate-300 font-mono whitespace-pre-wrap overflow-auto h-full">
            {content.length > 100000 ? content.substring(0, 100000) + "\n\n... (truncated)" : content}
          </pre>
        );

      default:
        return (
          <div className="flex flex-col items-center justify-center h-full text-slate-400">
            <IconFile className="w-12 h-12 mb-3 text-slate-600" />
            <p>Preview not available for this file type</p>
          </div>
        );
    }
  };

  return (
    <div className="flex flex-col h-full bg-slate-900 border-l border-slate-700/50">
      {/* Preview header */}
      <div className="flex items-center justify-between px-4 py-3 bg-slate-800/50 border-b border-slate-700/50">
        <div className="flex items-center gap-3 min-w-0">
          <FileTypeIcon mimeType={file.mime_type} filename={file.filename} className="w-5 h-5 flex-shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-200 truncate">{file.filename}</p>
            <p className="text-xs text-slate-500">{formatFileSize(file.size_bytes)}</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <a
            href={downloadUrl}
            download={file.filename}
            className="p-2 text-emerald-400 hover:text-emerald-300 transition-colors"
            title="Download"
          >
            <IconDownload className="w-4 h-4" />
          </a>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-200 transition-colors"
          >
            <IconX className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Preview content */}
      <div className="flex-1 overflow-y-auto bg-slate-950/50 scrollbar-chat-hover">{renderContent()}</div>
    </div>
  );
};

// CSV Preview component
const CsvPreview = ({ content }: { content: string }) => {
  try {
    const lines = content.split("\n").filter((line) => line.trim());
    const headers = lines[0]?.split(",").map((h) => h.trim().replace(/^"|"$/g, "")) || [];
    const rows = lines.slice(1, 101).map((line) => {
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
      <div className="overflow-auto h-full">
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

// Filter category buttons
const filterCategories: { value: FilterCategory; label: string; icon: typeof IconFile }[] = [
  { value: "all", label: "All", icon: IconFolder },
  { value: "image", label: "Images", icon: IconPhoto },
  { value: "pdf", label: "PDFs", icon: IconFileTypePdf },
  { value: "code", label: "Code", icon: IconFileCode },
  { value: "data", label: "Data", icon: IconFileSpreadsheet },
  { value: "document", label: "Docs", icon: IconFileText },
];

// Main modal content
const FilesModalContent = ({ isOpen, onClose, sessionId }: FilesModalProps) => {
  const [files, setFiles] = useState<SessionFile[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterCategory, setFilterCategory] = useState<FilterCategory>("all");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [previewFile, setPreviewFile] = useState<SessionFile | null>(null);

  const fetchFiles = useCallback(async () => {
    if (!sessionId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await listSessionFiles(sessionId);
      setFiles(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load files");
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    if (isOpen && sessionId) {
      fetchFiles();
    }
  }, [isOpen, sessionId, fetchFiles]);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (previewFile) {
          setPreviewFile(null);
        } else {
          onClose();
        }
      }
    };
    if (isOpen) {
      window.addEventListener("keydown", handleEscape);
      document.body.style.overflow = "hidden";
    }
    return () => {
      window.removeEventListener("keydown", handleEscape);
      document.body.style.overflow = "";
    };
  }, [isOpen, onClose, previewFile]);

  const filteredFiles = useMemo(() => {
    return files.filter((file) => {
      // Search filter
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        if (!file.filename.toLowerCase().includes(query)) {
          return false;
        }
      }

      // Category filter
      if (filterCategory !== "all") {
        const category = getFileTypeCategory(file.mime_type, file.filename);
        if (category !== filterCategory) {
          return false;
        }
      }

      return true;
    });
  }, [files, searchQuery, filterCategory]);

  const handleDownloadAll = async () => {
    for (const file of filteredFiles) {
      const url = getSessionFileDownloadUrl(sessionId, file.local_id);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      // Small delay between downloads
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  };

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
          <div className="absolute inset-0 bg-black/80 backdrop-blur-md" />

          {/* Modal */}
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            onClick={(e) => e.stopPropagation()}
            className="relative bg-slate-900 border border-slate-700/50 rounded-2xl shadow-2xl overflow-hidden flex flex-col"
            style={{ width: "85vw", height: "85vh", zIndex: 100000 }}
          >
            {/* Header */}
            <div className="flex-shrink-0 flex items-center justify-between px-6 py-4 bg-slate-800/80 border-b border-slate-700/50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500/20 to-teal-500/20 border border-emerald-500/30 flex items-center justify-center">
                  <IconFolder className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <h2 className="text-xl font-semibold text-white">Session Files</h2>
                  <p className="text-sm text-slate-400">
                    {files.length} file{files.length !== 1 ? "s" : ""} generated
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {/* Download all */}
                {filteredFiles.length > 0 && (
                  <button
                    onClick={handleDownloadAll}
                    className="flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/30 transition-colors"
                  >
                    <IconDownload className="w-4 h-4" />
                    Download All
                  </button>
                )}

                {/* Refresh */}
                <button
                  onClick={fetchFiles}
                  disabled={loading}
                  className="p-2 rounded-lg bg-slate-700/50 text-slate-300 hover:bg-slate-700 transition-colors disabled:opacity-50"
                  title="Refresh"
                >
                  <IconRefresh className={`w-5 h-5 ${loading ? "animate-spin" : ""}`} />
                </button>

                {/* Close */}
                <button
                  onClick={onClose}
                  className="p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-700/50 transition-colors"
                >
                  <IconX className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Toolbar */}
            <div className="flex-shrink-0 flex items-center gap-4 px-6 py-3 bg-slate-800/40 border-b border-slate-700/30">
              {/* Search */}
              <div className="relative flex-1 max-w-md">
                <IconSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  type="text"
                  placeholder="Search files..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 bg-slate-900/50 border border-slate-700/50 rounded-lg text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/50"
                />
              </div>

              {/* Filter categories */}
              <div className="flex items-center gap-1 p-1 bg-slate-900/50 rounded-lg border border-slate-700/50">
                {filterCategories.map(({ value, label, icon: Icon }) => (
                  <button
                    key={value}
                    onClick={() => setFilterCategory(value)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      filterCategory === value
                        ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                        : "text-slate-400 hover:text-slate-200 hover:bg-slate-700/50"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {label}
                  </button>
                ))}
              </div>

              {/* View toggle */}
              <div className="flex items-center gap-1 p-1 bg-slate-900/50 rounded-lg border border-slate-700/50">
                <button
                  onClick={() => setViewMode("grid")}
                  className={`p-1.5 rounded-md transition-colors ${
                    viewMode === "grid" ? "bg-slate-700 text-slate-200" : "text-slate-500 hover:text-slate-300"
                  }`}
                  title="Grid view"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
                  </svg>
                </button>
                <button
                  onClick={() => setViewMode("list")}
                  className={`p-1.5 rounded-md transition-colors ${
                    viewMode === "list" ? "bg-slate-700 text-slate-200" : "text-slate-500 hover:text-slate-300"
                  }`}
                  title="List view"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                  </svg>
                </button>
              </div>
            </div>

            {/* Content */}
            <div className="flex-1 flex overflow-hidden">
              {/* File list */}
              <div className={`flex-1 overflow-y-auto scrollbar-chat-hover ${previewFile ? "w-1/2" : "w-full"}`}>
                {loading ? (
                  <div className="flex items-center justify-center h-full">
                    <div className="text-center">
                      <div className="w-12 h-12 border-4 border-slate-600 border-t-emerald-400 rounded-full animate-spin mx-auto mb-4" />
                      <p className="text-slate-400">Loading files...</p>
                    </div>
                  </div>
                ) : error ? (
                  <div className="flex items-center justify-center h-full">
                    <div className="text-center px-4">
                      <div className="w-16 h-16 mx-auto mb-4 bg-red-500/10 rounded-full flex items-center justify-center">
                        <IconX className="w-8 h-8 text-red-400" />
                      </div>
                      <h3 className="text-lg font-medium text-white mb-2">Failed to Load Files</h3>
                      <p className="text-slate-400 mb-4">{error}</p>
                      <button
                        onClick={fetchFiles}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors"
                      >
                        Try Again
                      </button>
                    </div>
                  </div>
                ) : filteredFiles.length === 0 ? (
                  <div className="flex items-center justify-center h-full">
                    <div className="text-center px-4">
                      <div className="w-16 h-16 mx-auto mb-4 bg-slate-800 rounded-full flex items-center justify-center">
                        <IconFolder className="w-8 h-8 text-slate-600" />
                      </div>
                      <h3 className="text-lg font-medium text-white mb-2">
                        {files.length === 0 ? "No Files Generated" : "No Matching Files"}
                      </h3>
                      <p className="text-slate-400">
                        {files.length === 0
                          ? "Files generated during analysis will appear here"
                          : "Try adjusting your search or filter criteria"}
                      </p>
                    </div>
                  </div>
                ) : viewMode === "grid" ? (
                  <div className="p-6 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                    {filteredFiles.map((file) => (
                      <FileCard
                        key={file.local_id}
                        file={file}
                        sessionId={sessionId}
                        onPreview={setPreviewFile}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="divide-y divide-slate-700/30">
                    {filteredFiles.map((file) => (
                      <FileRow
                        key={file.local_id}
                        file={file}
                        sessionId={sessionId}
                        onPreview={setPreviewFile}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Preview panel */}
              {previewFile && (
                <motion.div
                  initial={{ width: 0, opacity: 0 }}
                  animate={{ width: "50%", opacity: 1 }}
                  exit={{ width: 0, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="border-l border-slate-700/50"
                >
                  <PreviewPanel
                    file={previewFile}
                    sessionId={sessionId}
                    onClose={() => setPreviewFile(null)}
                  />
                </motion.div>
              )}
            </div>

            {/* Footer */}
            <div className="flex-shrink-0 px-6 py-3 bg-slate-800/40 border-t border-slate-700/30 text-xs text-slate-500">
              {filteredFiles.length} of {files.length} file{files.length !== 1 ? "s" : ""} shown
              {searchQuery && ` • Filtered by "${searchQuery}"`}
              {filterCategory !== "all" && ` • Category: ${filterCategory}`}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

// Export portal-wrapped component
export const FilesModal = (props: FilesModalProps) => {
  if (typeof document === "undefined") return null;
  return createPortal(<FilesModalContent {...props} />, document.body);
};

