import { useState, useEffect, useCallback } from "react";
import { IconFolder } from "@tabler/icons-react";
import { motion, AnimatePresence } from "motion/react";
import { listSessionFiles } from "../../utils/api";
import { FilesModal } from "./FilesModal";
import { useAppStore } from "../../stores/appStore";

interface FilesButtonProps {
  sessionId: string;
  className?: string;
}

export const FilesButton = ({ sessionId, className = "" }: FilesButtonProps) => {
  const [fileCount, setFileCount] = useState(0);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const stageStatus = useAppStore((s) => s.stageStatus);

  const fetchFileCount = useCallback(async () => {
    if (!sessionId) return;
    try {
      const files = await listSessionFiles(sessionId);
      setFileCount(files.length);
    } catch (error) {
      console.error("Error fetching file count:", error);
    }
  }, [sessionId]);

  // Fetch on mount and when session changes
  useEffect(() => {
    fetchFileCount();
  }, [fetchFileCount]);

  // Fetch when stage completes (files are generated at end of stage)
  useEffect(() => {
    if (stageStatus === "complete") {
      // Small delay to ensure files are synced
      const timeout = setTimeout(fetchFileCount, 1000);
      return () => clearTimeout(timeout);
    }
  }, [stageStatus, fetchFileCount]);

  // Refresh when modal closes (in case user downloaded/viewed files)
  const handleModalClose = () => {
    setIsModalOpen(false);
  };

  // Refresh when modal opens
  const handleOpenModal = () => {
    fetchFileCount();
    setIsModalOpen(true);
  };

  return (
    <>
      <motion.button
        whileHover={{ scale: 1.1 }}
        whileTap={{ scale: 0.95 }}
        onClick={handleOpenModal}
        className={`relative flex items-center justify-center p-1.5 rounded-md hover:bg-white/5 transition-colors ${className}`}
        title={`Session files (${fileCount})`}
      >
        <IconFolder className="w-5 h-5 text-slate-400 hover:text-slate-300 transition-colors" />

        {/* File count badge */}
        <AnimatePresence mode="wait">
          {fileCount > 0 && (
            <motion.span
              key={fileCount}
              initial={{ scale: 0.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.5, opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="absolute -top-1.5 -right-1.5 flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-bold rounded-full bg-emerald-500 text-white shadow-lg"
            >
              {fileCount > 99 ? "99+" : fileCount}
            </motion.span>
          )}
        </AnimatePresence>
      </motion.button>

      <FilesModal
        isOpen={isModalOpen}
        onClose={handleModalClose}
        sessionId={sessionId}
      />
    </>
  );
};
