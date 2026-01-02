import { useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import { IconX, IconTable, IconColumns, IconListNumbers, IconFileSpreadsheet, IconPlayerPlay, IconLoader2, IconCheck } from "@tabler/icons-react";
import type { DatasetPreview } from "../../types";
import { formatBytes } from "../../lib/utils";

type Props = {
  open: boolean;
  preview?: DatasetPreview;
  loading: boolean;
  isLoaded?: boolean;
  isLoadingAction?: boolean;
  onClose: () => void;
  onLoadForAnalysis: () => Promise<void>;
};

export const DatasetPreviewModal = ({
  open,
  preview,
  loading,
  isLoaded,
  isLoadingAction,
  onClose,
  onLoadForAnalysis,
}: Props) => {
  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isLoadingAction) onClose();
    };
    if (open) window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [open, onClose, isLoadingAction]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          onClick={!isLoadingAction ? onClose : undefined}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl max-h-[85vh] bg-slate-900/95 border border-white/10 rounded-2xl shadow-2xl overflow-hidden flex flex-col"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-white/5">
                  {isLoadingAction ? (
                    <IconLoader2 className="w-5 h-5 text-blue-400 animate-spin" />
                  ) : isLoaded ? (
                    <IconCheck className="w-5 h-5 text-emerald-400" />
                  ) : (
                    <IconTable className="w-5 h-5 text-slate-300" />
                  )}
                </div>
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold text-white truncate">
                    {preview?.metadata.name ?? "Loading..."}
                  </h2>
                  {isLoadingAction ? (
                    <p className="text-sm text-blue-400">Loading dataset...</p>
                  ) : isLoaded ? (
                    <p className="text-sm text-emerald-400">Dataset loaded</p>
                  ) : preview?.metadata.description ? (
                    <p className="text-sm text-slate-400 truncate">{preview.metadata.description}</p>
                  ) : null}
                </div>
              </div>
              <button
                onClick={onClose}
                disabled={isLoadingAction}
                className="p-2 rounded-lg hover:bg-white/5 transition-colors disabled:opacity-50"
                aria-label="Close"
              >
                <IconX className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-auto">
              {loading && (
                <div className="flex items-center justify-center py-20">
                  <IconLoader2 className="w-6 h-6 text-slate-400 animate-spin" />
                </div>
              )}

              {!loading && preview && (
                <div className="p-5 space-y-5">
                  {/* Stats Row */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <StatCard
                      icon={<IconListNumbers className="w-4 h-4" />}
                      label="Rows"
                      value={preview.rowCount.toLocaleString()}
                    />
                    <StatCard
                      icon={<IconColumns className="w-4 h-4" />}
                      label="Columns"
                      value={preview.columnCount.toString()}
                    />
                    <StatCard
                      icon={<IconFileSpreadsheet className="w-4 h-4" />}
                      label="Size"
                      value={formatBytes(preview.metadata.sizeBytes)}
                    />
                    <StatCard
                      icon={<IconTable className="w-4 h-4" />}
                      label="Format"
                      value={preview.metadata.filename?.split(".").pop()?.toUpperCase() || "CSV"}
                    />
                  </div>

                  {/* Column Pills */}
                  <div>
                    <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-2">
                      Columns
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {preview.columns.slice(0, 20).map((col) => (
                        <span
                          key={col}
                          className="text-xs bg-white/5 text-slate-300 px-2.5 py-1 rounded-md border border-white/5"
                        >
                          {col}
                        </span>
                      ))}
                      {preview.columns.length > 20 && (
                        <span className="text-xs text-slate-500 px-2 py-1">
                          +{preview.columns.length - 20} more
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Data Table */}
                  <div>
                    <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-2">
                      Sample Data
                    </p>
                    <div className="border border-white/5 rounded-xl overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="bg-white/[0.02]">
                              {preview.columns.map((col) => (
                                <th
                                  key={col}
                                  className="px-3 py-2.5 text-left text-xs font-medium text-slate-400 whitespace-nowrap border-b border-white/5"
                                >
                                  {col}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {preview.rows.slice(0, 10).map((row, idx) => (
                              <tr
                                key={idx}
                                className="border-b border-white/[0.02] hover:bg-white/[0.02] transition-colors"
                              >
                                {preview.columns.map((col) => (
                                  <td
                                    key={col}
                                    className="px-3 py-2 text-slate-300 whitespace-nowrap max-w-[200px] truncate"
                                    title={String((row as Record<string, unknown>)?.[col] ?? "")}
                                  >
                                    {String((row as Record<string, unknown>)?.[col] ?? "")}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      {preview.rows.length > 10 && (
                        <div className="px-3 py-2 text-xs text-slate-500 bg-white/[0.01] border-t border-white/5">
                          Showing 10 of {preview.rowCount.toLocaleString()} rows
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between px-5 py-4 border-t border-white/5 bg-white/[0.01]">
              <button
                onClick={onClose}
                disabled={isLoadingAction}
                className="px-4 py-2 text-sm text-slate-400 hover:text-slate-200 transition-colors disabled:opacity-50"
              >
                Close
              </button>
              <button
                onClick={onLoadForAnalysis}
                disabled={loading || isLoadingAction || isLoaded}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  isLoadingAction
                    ? "bg-blue-500/20 text-blue-400"
                    : isLoaded
                    ? "bg-emerald-500/20 text-emerald-400 cursor-default"
                    : "bg-white text-slate-900 hover:bg-slate-100"
                } disabled:cursor-not-allowed`}
              >
                {isLoadingAction ? (
                  <>
                    <IconLoader2 className="w-4 h-4 animate-spin" />
                    Loading...
                  </>
                ) : isLoaded ? (
                  <>
                    <IconCheck className="w-4 h-4" />
                    Loaded
                  </>
                ) : (
                  <>
                    <IconPlayerPlay className="w-4 h-4" />
                    Load & Start Analysis
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

const StatCard = ({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) => (
  <div className="flex items-center gap-3 p-3 rounded-xl bg-white/[0.02] border border-white/5">
    <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-white/5 text-slate-400">
      {icon}
    </div>
    <div>
      <p className="text-xs text-slate-500">{label}</p>
      <p className="text-sm font-semibold text-white">{value}</p>
    </div>
  </div>
);
