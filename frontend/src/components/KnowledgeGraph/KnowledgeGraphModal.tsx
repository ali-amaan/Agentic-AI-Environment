import { useEffect, useState, useCallback, useRef } from "react";
import { AnimatePresence, motion } from "motion/react";
import { IconX, IconRefresh, IconChartDots3, IconTrash, IconDownload } from "@tabler/icons-react";
import html2canvas from "html2canvas";
import { KnowledgeGraphVisualizer } from "./KnowledgeGraphVisualizer";
import { getGraphData, clearGraph, type GraphNode, type GraphRelationship } from "../../utils/api";

interface KnowledgeGraphModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type LoadingState = "idle" | "loading" | "success" | "error";

export const KnowledgeGraphModal = ({ isOpen, onClose }: KnowledgeGraphModalProps) => {
  const [loadingState, setLoadingState] = useState<LoadingState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [nodes, setNodes] = useState<GraphNode[]>([]);
  const [relationships, setRelationships] = useState<GraphRelationship[]>([]);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [showDownloadMenu, setShowDownloadMenu] = useState(false);
  const visualizerRef = useRef<HTMLDivElement>(null);
  const downloadButtonRef = useRef<HTMLButtonElement>(null);

  const fetchData = useCallback(async () => {
    setLoadingState("loading");
    setError(null);

    try {
      const data = await getGraphData(150);
      
      if (data.error) {
        setError(data.error);
        setLoadingState("error");
        return;
      }

      setNodes(data.nodes);
      setRelationships(data.relationships);
      setLoadingState("success");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load graph data");
      setLoadingState("error");
    }
  }, []);

  const handleClearGraph = useCallback(async () => {
    setClearing(true);
    setError(null);

    try {
      const result = await clearGraph();
      
      if (!result.success || result.error) {
        setError(result.error || "Failed to clear graph");
        setClearing(false);
        setShowClearConfirm(false);
        return;
      }

      // Clear local state
      setNodes([]);
      setRelationships([]);
      setShowClearConfirm(false);
      
      // Refresh to show empty graph
      await fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to clear graph");
    } finally {
      setClearing(false);
    }
  }, [fetchData]);

  const handleDownloadJSON = useCallback(() => {
    const graphData = {
      nodes,
      relationships,
      exportedAt: new Date().toISOString(),
    };
    
    const dataStr = JSON.stringify(graphData, null, 2);
    const dateStr = new Date().toISOString().split("T")[0];
    const timeStr = new Date().toTimeString().split(" ")[0].replace(/:/g, "-");
    const filename = `knowledge-graph-${dateStr}-${timeStr}.json`;
    
    // Create blob with explicit type
    const dataBlob = new Blob([dataStr], { 
      type: "application/json;charset=utf-8"
    });
    
    // Try using File API if available for better browser support
    let file: Blob | File = dataBlob;
    if (typeof File !== "undefined") {
      try {
        file = new File([dataStr], filename, { 
          type: "application/json;charset=utf-8" 
        });
      } catch (e) {
        // Fallback to Blob if File constructor fails
        file = dataBlob;
      }
    }
    
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    
    // Set download attribute with full filename including extension
    link.download = filename;
    link.setAttribute("download", filename);
    link.href = url;
    link.style.display = "none";
    link.setAttribute("type", "application/json");
    
    document.body.appendChild(link);
    
    // Trigger download
    const clickEvent = new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
      view: window
    });
    link.dispatchEvent(clickEvent);
    
    // Clean up after a delay to ensure download starts
    setTimeout(() => {
      if (link.parentNode) {
        document.body.removeChild(link);
      }
      URL.revokeObjectURL(url);
    }, 200);
  }, [nodes, relationships]);

  const handleDownloadImage = useCallback(async () => {
    if (!visualizerRef.current) {
      console.error("Visualizer ref not available");
      return;
    }

    try {
      // Hide UI overlays temporarily for cleaner screenshot
      const overlays = visualizerRef.current.querySelectorAll(".absolute");
      const originalDisplay: string[] = [];
      overlays.forEach((overlay) => {
        const el = overlay as HTMLElement;
        originalDisplay.push(el.style.display);
        // Only hide panels, keep the graph visible
        if (el.classList.contains("bg-slate-800")) {
          el.style.display = "none";
        }
      });

      // Capture the visualization
      const canvas = await html2canvas(visualizerRef.current, {
        backgroundColor: "#0f172a", // slate-900
        scale: 2, // Higher resolution
        logging: false,
      });

      // Restore overlays
      overlays.forEach((overlay, index) => {
        const el = overlay as HTMLElement;
        el.style.display = originalDisplay[index];
      });

      // Download the image
      canvas.toBlob((blob) => {
        if (!blob) {
          console.error("Failed to create blob from canvas");
          return;
        }
        
        const dateStr = new Date().toISOString().split("T")[0];
        const timeStr = new Date().toTimeString().split(" ")[0].replace(/:/g, "-");
        const filename = `knowledge-graph-${dateStr}-${timeStr}.png`;
        
        // Try using File API if available for better browser support
        let file: Blob | File = blob;
        if (typeof File !== "undefined") {
          try {
            file = new File([blob], filename, { 
              type: "image/png" 
            });
          } catch (e) {
            // Fallback to Blob if File constructor fails
            file = blob;
          }
        }
        
        const url = URL.createObjectURL(file);
        const link = document.createElement("a");
        
        // Set download attribute with full filename including extension
        link.download = filename;
        link.setAttribute("download", filename);
        link.href = url;
        link.style.display = "none";
        link.setAttribute("type", "image/png");
        
        document.body.appendChild(link);
        
        // Trigger download
        const clickEvent = new MouseEvent("click", {
          bubbles: true,
          cancelable: true,
          view: window
        });
        link.dispatchEvent(clickEvent);
        
        // Clean up after a delay to ensure download starts
        setTimeout(() => {
          if (link.parentNode) {
            document.body.removeChild(link);
          }
          URL.revokeObjectURL(url);
        }, 200);
      }, "image/png");
    } catch (err) {
      console.error("Failed to capture graph image:", err);
      setError(err instanceof Error ? err.message : "Failed to download image");
    }
  }, []);

  // Fetch data when modal opens
  useEffect(() => {
    if (isOpen) {
      fetchData();
    } else {
      // Reset state when modal closes
      setLoadingState("idle");
      setError(null);
    }
  }, [isOpen, fetchData]);

  // Handle escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        if (showDownloadMenu) {
          setShowDownloadMenu(false);
        } else {
          onClose();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose, showDownloadMenu]);

  // Close download menu when clicking outside
  useEffect(() => {
    if (!showDownloadMenu) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (
        downloadButtonRef.current &&
        !downloadButtonRef.current.contains(e.target as Node) &&
        !(e.target as HTMLElement).closest(".download-menu")
      ) {
        setShowDownloadMenu(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showDownloadMenu]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[250] flex items-center justify-center bg-black/70 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            onClick={(e) => e.stopPropagation()}
            className="relative bg-slate-900 border border-slate-700/50 rounded-xl shadow-2xl overflow-hidden"
            style={{ width: "85vw", height: "85vh" }}
          >
            {/* Header */}
            <div className="absolute top-0 left-0 right-0 z-10 flex items-center justify-between px-6 py-4 bg-slate-900/90 backdrop-blur-sm border-b border-slate-700/50">
              <div className="flex items-center gap-3">
                <IconChartDots3 className="w-6 h-6 text-emerald-400" />
                <div>
                  <h2 className="text-xl font-semibold text-white">Knowledge Graph</h2>
                  <p className="text-sm text-slate-400">Interactive visualization of stored knowledge</p>
                </div>
              </div>
              
              <div className="flex items-center gap-2">
                {/* Download button with dropdown */}
                <div className="relative">
                  <button
                    ref={downloadButtonRef}
                    onClick={() => setShowDownloadMenu(!showDownloadMenu)}
                    disabled={loadingState !== "success" || nodes.length === 0}
                    className="p-2 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 transition-colors disabled:opacity-50 relative"
                    title="Download graph"
                  >
                    <IconDownload className="w-5 h-5 text-slate-400" />
                  </button>
                  
                  {/* Download menu dropdown */}
                  {showDownloadMenu && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.95, y: -10 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95, y: -10 }}
                      className="download-menu absolute top-full right-0 mt-2 bg-slate-800 border border-slate-600 rounded-lg shadow-xl z-50 min-w-[180px]"
                    >
                      <button
                        onClick={() => {
                          handleDownloadJSON();
                          setShowDownloadMenu(false);
                        }}
                        className="w-full px-4 py-2 text-left text-sm text-slate-300 hover:bg-slate-700 transition-colors rounded-t-lg"
                      >
                        Download as JSON
                      </button>
                      <button
                        onClick={() => {
                          handleDownloadImage();
                          setShowDownloadMenu(false);
                        }}
                        className="w-full px-4 py-2 text-left text-sm text-slate-300 hover:bg-slate-700 transition-colors rounded-b-lg"
                      >
                        Download as Image
                      </button>
                    </motion.div>
                  )}
                </div>
                
                {/* Clear graph button */}
                <button
                  onClick={() => setShowClearConfirm(true)}
                  disabled={loadingState === "loading" || clearing}
                  className="p-2 rounded-lg bg-red-500/10 border border-red-500/20 hover:bg-red-500/20 transition-colors disabled:opacity-50"
                  title="Clear graph (destructive)"
                >
                  <IconTrash className="w-5 h-5 text-red-400" />
                </button>
                
                {/* Refresh button */}
                <button
                  onClick={fetchData}
                  disabled={loadingState === "loading"}
                  className="p-2 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 transition-colors disabled:opacity-50"
                  title="Refresh graph"
                >
                  <IconRefresh 
                    className={`w-5 h-5 text-slate-400 ${loadingState === "loading" ? "animate-spin" : ""}`} 
                  />
                </button>
                
                {/* Close button */}
                <button
                  onClick={onClose}
                  className="p-2 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 transition-colors"
                >
                  <IconX className="w-5 h-5 text-slate-400" />
                </button>
              </div>
            </div>

            {/* Clear confirmation dialog */}
            {showClearConfirm && (
              <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/80 backdrop-blur-sm">
                <motion.div
                  initial={{ scale: 0.95, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.95, opacity: 0 }}
                  className="bg-slate-800 border border-red-500/30 rounded-xl p-6 max-w-md mx-4 shadow-2xl"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-12 h-12 rounded-full bg-red-500/10 flex items-center justify-center">
                      <IconTrash className="w-6 h-6 text-red-400" />
                    </div>
                    <div>
                      <h3 className="text-lg font-semibold text-white">Clear Knowledge Graph</h3>
                      <p className="text-sm text-slate-400">This action cannot be undone</p>
                    </div>
                  </div>
                  
                  <p className="text-slate-300 mb-6">
                    Are you sure you want to delete all nodes and relationships from the knowledge graph? 
                    This will permanently remove all stored knowledge.
                  </p>
                  
                  <div className="flex gap-3">
                    <button
                      onClick={() => setShowClearConfirm(false)}
                      disabled={clearing}
                      className="flex-1 px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white transition-colors disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleClearGraph}
                      disabled={clearing}
                      className="flex-1 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      {clearing ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                          Clearing...
                        </>
                      ) : (
                        "Clear Graph"
                      )}
                    </button>
                  </div>
                </motion.div>
              </div>
            )}

            {/* Content area */}
            <div className="absolute inset-0 pt-[72px]">
              {/* Loading state */}
              {loadingState === "loading" && (
                <div className="flex items-center justify-center h-full">
                  <div className="text-center">
                    <div className="inline-block w-12 h-12 border-4 border-slate-600 border-t-emerald-400 rounded-full animate-spin mb-4" />
                    <p className="text-slate-400">Loading knowledge graph...</p>
                  </div>
                </div>
              )}

              {/* Error state */}
              {loadingState === "error" && (
                <div className="flex items-center justify-center h-full">
                  <div className="text-center max-w-md px-4">
                    <div className="w-16 h-16 mx-auto mb-4 bg-red-500/10 rounded-full flex items-center justify-center">
                      <IconX className="w-8 h-8 text-red-400" />
                    </div>
                    <h3 className="text-lg font-medium text-white mb-2">Failed to Load Graph</h3>
                    <p className="text-slate-400 mb-4">{error || "An unexpected error occurred"}</p>
                    <button
                      onClick={fetchData}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors"
                    >
                      Try Again
                    </button>
                  </div>
                </div>
              )}

              {/* Success state with graph */}
              {loadingState === "success" && (
                <KnowledgeGraphVisualizer
                  ref={visualizerRef}
                  nodes={nodes}
                  relationships={relationships}
                />
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

