import { useEffect, useState, useCallback } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  IconX,
  IconDatabase,
  IconCheck,
  IconLoader2,
  IconPlayerPlay,
  IconTable,
  IconSearch,
  IconPlus,
  IconFileSpreadsheet,
  IconExternalLink,
  IconUnlink,
} from "@tabler/icons-react";
import type { DatasetMeta } from "../../types";
import {
  listDatasets,
  fetchDatasetText,
  uploadDataset,
  fetchSuggestedTasks,
} from "../../utils/api";
import { useAppStore } from "../../stores/appStore";
import { formatBytes, formatDate } from "../../lib/utils";
import { cn } from "../../lib/utils";

type Props = {
  isOpen: boolean;
  onClose: () => void;
  onNavigateToDataLibrary?: () => void;
};

export const MountDatasetModal = ({
  isOpen,
  onClose,
  onNavigateToDataLibrary,
}: Props) => {
  const sessionId = useAppStore((s) => s.sessionId);
  const activeDatasetId = useAppStore((s) => s.activeDatasetId);
  const stage = useAppStore((s) => s.stage);
  const wsStatus = useAppStore((s) => s.wsStatus);
  const setDataset = useAppStore((s) => s.setDataset);
  const setSuggestedTasks = useAppStore((s) => s.setSuggestedTasks);
  const setSuggestionsLoading = useAppStore((s) => s.setSuggestionsLoading);

  const [datasets, setDatasets] = useState<DatasetMeta[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingDatasetId, setLoadingDatasetId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const fetchDatasets = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listDatasets();
      setDatasets(data);
    } catch (error) {
      console.error("Error fetching datasets:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      fetchDatasets();
    }
  }, [isOpen, fetchDatasets]);

  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loadingDatasetId) onClose();
    };
    if (isOpen) window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [isOpen, onClose, loadingDatasetId]);

  const [isUnmounting, setIsUnmounting] = useState(false);

  const handleMount = async (dataset: DatasetMeta) => {
    if (!sessionId || loadingDatasetId) return;

    // If already mounted, just close
    if (dataset.id === activeDatasetId) {
      onClose();
      return;
    }

    // Wait for WebSocket connection if it's not ready yet (but don't block indefinitely)
    // This helps avoid errors when mounting dataset right after session reset
    if (wsStatus !== "open") {
      // If WebSocket is not open, wait a bit for reconnection (max 2 seconds)
      let attempts = 0;
      const maxAttempts = 10;
      while (wsStatus !== "open" && attempts < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 200));
        attempts++;
        // Re-check wsStatus from store
        const currentStatus = useAppStore.getState().wsStatus;
        if (currentStatus === "open") break;
      }
    }

    setLoadingDatasetId(dataset.id);
    try {
      // Fetch dataset content
      const content = await fetchDatasetText(dataset.id);

      // Upload to current session (no new session creation)
      await uploadDataset(sessionId, content, dataset.openaiFileId);

      // Update store
      setDataset(content, dataset.id, dataset.name);

      // Fetch suggestions based on current stage
      setSuggestionsLoading(true);
      try {
        const suggestions = await fetchSuggestedTasks(sessionId, stage);
        setSuggestedTasks(suggestions);
      } catch (error) {
        console.error("Error fetching suggestions:", error);
        setSuggestionsLoading(false);
      }

      // Close modal
      onClose();
    } catch (error) {
      console.error("Error mounting dataset:", error);
    } finally {
      setLoadingDatasetId(null);
    }
  };

  const handleUnmount = async () => {
    if (!sessionId || isUnmounting) return;
    
    setIsUnmounting(true);
    try {
      // Clear dataset from session (upload empty content)
      await uploadDataset(sessionId, "", undefined);
      
      // Clear from store
      setDataset("", undefined, undefined);
      
      // Close modal
      onClose();
    } catch (error) {
      console.error("Error unmounting dataset:", error);
    } finally {
      setIsUnmounting(false);
    }
  };

  const filteredDatasets = datasets.filter(
    (ds) =>
      ds.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      ds.description?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="fixed inset-0 z-[250] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          onClick={!loadingDatasetId ? onClose : undefined}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-[85vw] max-w-4xl h-[85vh] bg-slate-900/95 border border-white/10 rounded-2xl shadow-2xl overflow-hidden flex flex-col"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
              <div className="flex items-center gap-3">
                <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500/20 to-blue-500/20 border border-emerald-500/20">
                  <IconDatabase className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-white">
                    Mount Dataset
                  </h2>
                  <p className="text-sm text-slate-400">
                    Select a dataset to use for analysis
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                disabled={!!loadingDatasetId}
                className="p-2 rounded-lg hover:bg-white/5 transition-colors disabled:opacity-50"
                aria-label="Close"
              >
                <IconX className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            {/* Search */}
            <div className="px-5 py-3 border-b border-white/5">
              <div className="relative">
                <IconSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  type="text"
                  placeholder="Search datasets..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/30 transition-all"
                />
              </div>
            </div>

            {/* Dataset List */}
            <div className="flex-1 overflow-y-auto p-3 scrollbar-chat-hover">
              {loading ? (
                <div className="flex items-center justify-center py-16">
                  <IconLoader2 className="w-6 h-6 text-slate-400 animate-spin" />
                </div>
              ) : filteredDatasets.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <IconFileSpreadsheet className="w-12 h-12 text-slate-600 mb-4" />
                  <p className="text-slate-400 mb-2">
                    {searchQuery
                      ? "No datasets match your search"
                      : "No datasets available"}
                  </p>
                  {onNavigateToDataLibrary && (
                    <button
                      onClick={() => {
                        onClose();
                        onNavigateToDataLibrary();
                      }}
                      className="flex items-center gap-2 text-sm text-emerald-400 hover:text-emerald-300 transition-colors"
                    >
                      <IconPlus className="w-4 h-4" />
                      Upload a dataset
                      <IconExternalLink className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredDatasets.map((dataset) => {
                    const isSelected = dataset.id === activeDatasetId;
                    const isLoading = dataset.id === loadingDatasetId;

                    return (
                      <motion.button
                        key={dataset.id}
                        onClick={() => handleMount(dataset)}
                        disabled={!!loadingDatasetId}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className={cn(
                          "w-full flex items-center gap-4 p-4 rounded-xl border transition-all text-left group",
                          isSelected
                            ? "bg-emerald-500/10 border-emerald-500/30"
                            : isLoading
                            ? "bg-blue-500/10 border-blue-500/30"
                            : "bg-white/[0.02] border-white/5 hover:bg-white/5 hover:border-white/10"
                        )}
                      >
                        {/* Icon */}
                        <div
                          className={cn(
                            "flex items-center justify-center w-10 h-10 rounded-lg transition-colors",
                            isSelected
                              ? "bg-emerald-500/20 text-emerald-400"
                              : isLoading
                              ? "bg-blue-500/20 text-blue-400"
                              : "bg-white/5 text-slate-400 group-hover:bg-white/10"
                          )}
                        >
                          {isLoading ? (
                            <IconLoader2 className="w-5 h-5 animate-spin" />
                          ) : isSelected ? (
                            <IconCheck className="w-5 h-5" />
                          ) : (
                            <IconTable className="w-5 h-5" />
                          )}
                        </div>

                        {/* Info */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-medium text-white truncate">
                              {dataset.name}
                            </h3>
                            {isSelected && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-medium">
                                MOUNTED
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="text-xs text-slate-500">
                              {formatBytes(dataset.sizeBytes)}
                            </span>
                            {dataset.rowCount !== undefined && (
                              <>
                                <span className="text-slate-600">·</span>
                                <span className="text-xs text-slate-500">
                                  {dataset.rowCount.toLocaleString()} rows
                                </span>
                              </>
                            )}
                            <span className="text-slate-600">·</span>
                            <span className="text-xs text-slate-500">
                              {formatDate(dataset.createdAt)}
                            </span>
                          </div>
                        </div>

                        {/* Action indicator */}
                        <div
                          className={cn(
                            "flex items-center justify-center w-8 h-8 rounded-lg transition-all",
                            isLoading
                              ? "opacity-0"
                              : isSelected
                              ? "opacity-0"
                              : "opacity-0 group-hover:opacity-100 bg-white/5"
                          )}
                        >
                          <IconPlayerPlay className="w-4 h-4 text-slate-400" />
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between px-5 py-4 border-t border-white/5 bg-white/[0.01]">
              <div className="flex items-center gap-3">
                <p className="text-xs text-slate-500">
                  {filteredDatasets.length} dataset
                  {filteredDatasets.length !== 1 ? "s" : ""} available
                </p>
                {/* Unmount button - only shown when a dataset is mounted */}
                {activeDatasetId && (
                  <button
                    onClick={handleUnmount}
                    disabled={!!loadingDatasetId || isUnmounting}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-rose-400 hover:text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isUnmounting ? (
                      <>
                        <IconLoader2 className="w-3.5 h-3.5 animate-spin" />
                        Unmounting...
                      </>
                    ) : (
                      <>
                        <IconUnlink className="w-3.5 h-3.5" />
                        Unmount Current
                      </>
                    )}
                  </button>
                )}
              </div>
              {onNavigateToDataLibrary && (
                <button
                  onClick={() => {
                    onClose();
                    onNavigateToDataLibrary();
                  }}
                  disabled={!!loadingDatasetId || isUnmounting}
                  className="flex items-center gap-1.5 text-sm text-slate-400 hover:text-slate-200 transition-colors disabled:opacity-50"
                >
                  <IconExternalLink className="w-3.5 h-3.5" />
                  Data Library
                </button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

