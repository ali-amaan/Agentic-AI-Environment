import { useState, useRef, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  IconDownload,
  IconCheck,
  IconLoader2,
  IconFileExport,
  IconFileImport,
  IconFileTypePdf,
} from "@tabler/icons-react";
import { generateAndDownloadPdf } from "../../report";
import { buildSessionSnapshot, downloadSnapshotJson, loadSnapshotFromFile } from "../../utils/sessionExport";
import { generatePdfFromImportedSnapshot } from "../../report";
import { useAppStore } from "../../stores/appStore";

export const ExportButton = () => {
  const activeDatasetName = useAppStore((s) => s.activeDatasetName);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [exportStatus, setExportStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [exportError, setExportError] = useState<string | null>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Close export menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setShowExportMenu(false);
      }
    };
    if (showExportMenu) {
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [showExportMenu]);

  // Export handlers
  const handleExportPdf = useCallback(async () => {
    setExportStatus("loading");
    setExportError(null);
    setShowExportMenu(false);
    
    try {
      const result = await generateAndDownloadPdf({
        title: activeDatasetName ? `Analysis: ${activeDatasetName}` : "Analysis Session Report",
        includeFilePreviews: true,
      });
      
      if (result.success) {
        setExportStatus("success");
        setTimeout(() => setExportStatus("idle"), 3000);
      } else {
        setExportStatus("error");
        setExportError(result.error || "Failed to generate PDF");
      }
    } catch (error) {
      setExportStatus("error");
      setExportError(error instanceof Error ? error.message : "Unknown error");
    }
  }, [activeDatasetName]);

  const handleExportJson = useCallback(async () => {
    setExportStatus("loading");
    setExportError(null);
    setShowExportMenu(false);
    
    try {
      const snapshot = await buildSessionSnapshot({
        title: activeDatasetName ? `Analysis: ${activeDatasetName}` : "Analysis Session Report",
        includeFilePreviews: true,
      });
      downloadSnapshotJson(snapshot);
      setExportStatus("success");
      setTimeout(() => setExportStatus("idle"), 3000);
    } catch (error) {
      setExportStatus("error");
      setExportError(error instanceof Error ? error.message : "Unknown error");
    }
  }, [activeDatasetName]);

  const handleImportJson = useCallback(async (file: File) => {
    setExportStatus("loading");
    setExportError(null);
    setShowExportMenu(false);
    
    try {
      const snapshot = await loadSnapshotFromFile(file);
      const result = await generatePdfFromImportedSnapshot(snapshot);
      
      if (result.success) {
        setExportStatus("success");
        setTimeout(() => setExportStatus("idle"), 3000);
      } else {
        setExportStatus("error");
        setExportError(result.error || "Failed to generate PDF from snapshot");
      }
    } catch (error) {
      setExportStatus("error");
      setExportError(error instanceof Error ? error.message : "Invalid snapshot file");
    }
  }, []);

  const handleFileInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleImportJson(file);
    }
    // Reset the input so the same file can be selected again
    e.target.value = "";
  }, [handleImportJson]);

  return (
    <div className="relative" ref={exportMenuRef}>
      <button
        onClick={() => setShowExportMenu(!showExportMenu)}
        disabled={exportStatus === "loading"}
        className={`relative flex items-center justify-center p-1.5 rounded-md transition-colors ${
          exportStatus === "loading"
            ? "text-amber-400 bg-amber-500/10"
            : exportStatus === "success"
            ? "text-emerald-400 bg-emerald-500/10"
            : exportStatus === "error"
            ? "text-rose-400 bg-rose-500/10"
            : "text-slate-400 hover:text-slate-300 hover:bg-white/5"
        }`}
        title="Export session"
      >
        {exportStatus === "loading" ? (
          <IconLoader2 className="w-5 h-5 animate-spin" />
        ) : exportStatus === "success" ? (
          <IconCheck className="w-5 h-5" />
        ) : (
          <IconDownload className="w-5 h-5" />
        )}
      </button>

      {/* Export Dropdown Menu */}
      <AnimatePresence>
        {showExportMenu && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.95 }}
            transition={{ duration: 0.15 }}
            className="absolute top-full right-0 mt-2 w-56 rounded-lg border border-slate-700/60 bg-slate-800/95 backdrop-blur-sm shadow-xl z-50 overflow-hidden"
          >
            <div className="px-3 py-2 border-b border-slate-700/50">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Export Session
              </span>
            </div>
            <div className="p-1.5">
              {/* Download PDF */}
              <motion.button
                onClick={handleExportPdf}
                whileHover={{ x: 2 }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md transition-all duration-150 hover:bg-slate-700/40"
              >
                <div className="w-8 h-8 rounded-lg bg-rose-500/10 border border-rose-500/20 flex items-center justify-center">
                  <IconFileTypePdf className="w-4 h-4 text-rose-400" />
                </div>
                <div className="flex-1 text-left">
                  <div className="text-xs font-medium text-slate-200">Download Report (PDF)</div>
                  <div className="text-[10px] text-slate-500">Full session report with chat, stats, files</div>
                </div>
              </motion.button>

              {/* Export JSON */}
              <motion.button
                onClick={handleExportJson}
                whileHover={{ x: 2 }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md transition-all duration-150 hover:bg-slate-700/40"
              >
                <div className="w-8 h-8 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center">
                  <IconFileExport className="w-4 h-4 text-blue-400" />
                </div>
                <div className="flex-1 text-left">
                  <div className="text-xs font-medium text-slate-200">Export Snapshot (JSON)</div>
                  <div className="text-[10px] text-slate-500">Portable file to regenerate report later</div>
                </div>
              </motion.button>

              <div className="my-1.5 border-t border-slate-700/50" />

              {/* Import JSON */}
              <motion.button
                onClick={() => fileInputRef.current?.click()}
                whileHover={{ x: 2 }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md transition-all duration-150 hover:bg-slate-700/40"
              >
                <div className="w-8 h-8 rounded-lg bg-purple-500/10 border border-purple-500/20 flex items-center justify-center">
                  <IconFileImport className="w-4 h-4 text-purple-400" />
                </div>
                <div className="flex-1 text-left">
                  <div className="text-xs font-medium text-slate-200">Import Snapshot</div>
                  <div className="text-[10px] text-slate-500">Load JSON to generate PDF</div>
                </div>
              </motion.button>
            </div>

            {/* Error display */}
            {exportError && (
              <div className="px-3 py-2 border-t border-slate-700/50 bg-rose-500/10">
                <p className="text-[10px] text-rose-400">{exportError}</p>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hidden file input for import */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        onChange={handleFileInputChange}
        className="hidden"
      />
    </div>
  );
};

