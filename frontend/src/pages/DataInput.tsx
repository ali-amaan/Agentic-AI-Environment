import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { IconDatabase, IconBrain, IconHome, IconPlus, IconLoader2, IconPalette } from "@tabler/icons-react";
import { AnimatePresence, motion } from "motion/react";
import { FloatingDock } from "../components/ui/FloatingDock";
import type { DockItem } from "../components/ui/FloatingDock";
import { Card } from "../components/shared/Card";
import { DatasetUpload } from "../components/DataStore/DatasetUpload";
import { DatasetCard } from "../components/DataStore/DatasetCard";
import { DatasetPreviewModal } from "../components/DataStore/DatasetPreviewModal";
import type { DatasetMeta, DatasetPreview } from "../types";
import {
  createSession,
  deleteDataset,
  fetchDatasetPreview,
  fetchDatasetText,
  fetchSuggestedTasks,
  listDatasets,
  datasetDownloadUrl,
  uploadDataset,
  uploadDatasetFile,
} from "../utils/api";
import { useAppStore } from "../stores/appStore";

export const DataInput = () => {
  const navigate = useNavigate();
  const setSessionId = useAppStore((s) => s.setSessionId);
  const setDataset = useAppStore((s) => s.setDataset);
  const setSuggested = useAppStore((s) => s.setSuggestedTasks);
  const setSuggestionsLoading = useAppStore((s) => s.setSuggestionsLoading);
  const resetSession = useAppStore((s) => s.resetSession);
  const activeDatasetId = useAppStore((s) => s.activeDatasetId);
  const activeDatasetName = useAppStore((s) => s.activeDatasetName);
  const stage = useAppStore((s) => s.stage);

  const [datasets, setDatasets] = useState<DatasetMeta[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [showUpload, setShowUpload] = useState(false);
  const [loadingDatasetId, setLoadingDatasetId] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewData, setPreviewData] = useState<DatasetPreview | undefined>(undefined);
  const [activePreviewDataset, setActivePreviewDataset] = useState<DatasetMeta | null>(null);

  const dockItems: DockItem[] = [
    { title: "Home", icon: <IconHome className="w-full h-full" />, onClick: () => navigate("/") },
    {
      title: "Dataset",
      icon: <IconDatabase className="w-full h-full" />,
      onClick: () => navigate("/data"),
      active: true,
    },
    { title: "Analysis", icon: <IconBrain className="w-full h-full" />, onClick: () => navigate("/analysis") },
    { title: "Design", icon: <IconPalette className="w-full h-full" />, onClick: () => navigate("/design") },
  ];

  const refreshDatasets = async () => {
    setLoadingList(true);
    const list = await listDatasets();
    setDatasets(list);
    setLoadingList(false);
  };

  useEffect(() => {
    void refreshDatasets();
  }, []);

  const handleUpload = async (file: File, info: { name?: string; description?: string }) => {
    await uploadDatasetFile(file, info);
    await refreshDatasets();
    setShowUpload(false);
  };

  const handleDelete = async (dataset: DatasetMeta) => {
    if (!confirm(`Delete "${dataset.name}"?`)) return;
    await deleteDataset(dataset.id);
    await refreshDatasets();
  };

  const handlePreview = async (dataset: DatasetMeta) => {
    setActivePreviewDataset(dataset);
    setPreviewOpen(true);
    setPreviewLoading(true);
    setPreviewData(undefined);
    const preview = await fetchDatasetPreview(dataset.id);
    setPreviewData(preview);
    setPreviewLoading(false);
  };

  const loadDatasetAndStartSession = async (dataset: DatasetMeta) => {
    setLoadingDatasetId(dataset.id);
    try {
      // Reset session state and create new session
      resetSession();
      const newSessionId = await createSession();
      setSessionId(newSessionId);

      // Fetch dataset content and set it
      const content = await fetchDatasetText(dataset.id);
      setDataset(content, dataset.id, dataset.name);

      // Upload to session (include OpenAI file ID if available)
      await uploadDataset(newSessionId, content, dataset.openaiFileId);

      // Close modal and navigate to analysis immediately
      setPreviewOpen(false);
      navigate("/analysis");

      // Load AI suggestions in background (will appear fast on Analysis page)
      setSuggestionsLoading(true);
      fetchSuggestedTasks(newSessionId, stage).then((tasks) => {
        setSuggested(tasks);
      });
    } finally {
      setLoadingDatasetId(null);
    }
  };

  const handleLoadFromCard = async (dataset: DatasetMeta) => {
    if (dataset.id === activeDatasetId) {
      navigate("/analysis");
      return;
    }
    await loadDatasetAndStartSession(dataset);
  };

  const handleLoadFromModal = async () => {
    if (!activePreviewDataset) return;
    await loadDatasetAndStartSession(activePreviewDataset);
  };

  return (
    <div className="relative min-h-screen">
      {/* Floating Dock at top */}
      <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50">
        <FloatingDock items={dockItems} />
      </div>

      {/* Mobile dock button */}
      <div className="fixed bottom-4 right-4 z-50 md:hidden">
        <FloatingDock items={dockItems} />
      </div>

      <div className="mt-20 max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-white tracking-tight">Datasets</h1>
            <p className="text-slate-400 mt-1">
              Your data library. Upload, manage, and load datasets for analysis.
            </p>
          </div>
          <button
            onClick={() => setShowUpload(!showUpload)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-slate-900 font-medium text-sm hover:bg-slate-100 transition-colors"
          >
            <IconPlus className="w-4 h-4" />
            Add Dataset
          </button>
        </div>

        {/* Active Dataset Banner */}
        {activeDatasetName && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center justify-between px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20"
          >
            <div className="flex items-center gap-3">
              <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-sm text-emerald-300">
                <span className="text-emerald-400 font-medium">{activeDatasetName}</span> is loaded for analysis
              </span>
            </div>
            <button
              onClick={() => navigate("/analysis")}
              className="text-sm text-emerald-400 hover:text-emerald-300 font-medium transition-colors"
            >
              Go to Analysis →
            </button>
          </motion.div>
        )}

        {/* Upload Section */}
        <AnimatePresence>
          {showUpload && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
            >
              <DatasetUpload onUpload={handleUpload} />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Dataset Grid */}
        <div>
          {loadingList && (
            <div className="flex items-center justify-center py-20">
              <IconLoader2 className="w-6 h-6 text-slate-400 animate-spin" />
            </div>
          )}

          {!loadingList && datasets.length === 0 && (
            <Card className="py-16 text-center">
              <IconDatabase className="w-12 h-12 text-slate-600 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-white mb-2">No datasets yet</h3>
              <p className="text-sm text-slate-400 mb-4">
                Upload your first dataset to get started with analysis.
              </p>
              <button
                onClick={() => setShowUpload(true)}
                className="text-sm text-blue-400 hover:text-blue-300 font-medium transition-colors"
              >
                Add your first dataset →
              </button>
            </Card>
          )}

          {!loadingList && datasets.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {datasets.map((ds) => (
                <motion.div
                  key={ds.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                >
                  <DatasetCard
                    dataset={ds}
                    isSelected={ds.id === activeDatasetId}
                    isLoading={ds.id === loadingDatasetId}
                    onPreview={handlePreview}
                    onLoad={handleLoadFromCard}
                    onDelete={handleDelete}
                    downloadUrl={datasetDownloadUrl(ds.id)}
                  />
                </motion.div>
              ))}
            </div>
          )}
        </div>
      </div>

      <DatasetPreviewModal
        open={previewOpen}
        preview={previewData}
        loading={previewLoading}
        isLoaded={activePreviewDataset?.id === activeDatasetId}
        isLoadingAction={loadingDatasetId === activePreviewDataset?.id}
        onClose={() => setPreviewOpen(false)}
        onLoadForAnalysis={handleLoadFromModal}
      />
    </div>
  );
};
