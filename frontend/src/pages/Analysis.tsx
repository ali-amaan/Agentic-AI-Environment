import { useEffect, useState, useRef, useCallback } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Card } from "../components/shared/Card";
import { ChatInterface } from "../components/Chat/ChatInterface";
import { AgentLogPanel } from "../components/Layout/AgentLogPanel";
import { FloatingDock } from "../components/ui/FloatingDock";
import type { DockItem } from "../components/ui/FloatingDock";
import { StageTransition } from "../components/ui/StageTransition";
import { KnowledgeGraphModal } from "../components/KnowledgeGraph";
import { TeamModal } from "../components/Team/TeamModal";
import { TeamAvatars } from "../components/Team/TeamAvatars";
import { useWebSocket } from "../hooks/useWebSocket";
import { useSession } from "../hooks/useSession";
import { useAppStore } from "../stores/appStore";
import { createSession, resetSession, fetchChatTitle, fetchSuggestedTasks } from "../utils/api";
import { useNavigate } from "react-router-dom";
import {
  IconHome,
  IconDatabase,
  IconBrain,
  IconLayoutSidebar,
  IconX,
  IconRefresh,
  IconNumber1,
  IconNumber2,
  IconNumber3,
  IconNumber4,
  IconNumber5,
  IconChartDots3,
} from "@tabler/icons-react";
import { FilesButton } from "../components/Chat/FilesButton";
import { ExportButton } from "../components/Chat/ExportButton";

export const Analysis = () => {
  const sessionId = useSession();
  const agentPanelOpen = useAppStore((s) => s.agentPanelOpen);
  const toggleAgentPanel = useAppStore((s) => s.toggleAgentPanel);
  const stageStatus = useAppStore((s) => s.stageStatus);
  const resetStore = useAppStore((s) => s.resetSession);
  const setSessionId = useAppStore((s) => s.setSessionId);
  const stage = useAppStore((s) => s.stage);
  const setStage = useAppStore((s) => s.setStage);
  const activeDatasetId = useAppStore((s) => s.activeDatasetId);
  const setSuggestedTasks = useAppStore((s) => s.setSuggestedTasks);
  const setSuggestionsLoading = useAppStore((s) => s.setSuggestionsLoading);
  const { send } = useWebSocket();
  const navigate = useNavigate();
  
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [showStageTransition, setShowStageTransition] = useState(false);
  const [transitionStage, setTransitionStage] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [contentVisible, setContentVisible] = useState(true);
  const prevStageRef = useRef(stage);
  const isInitialMountRef = useRef(true);
  
  // Knowledge Graph state
  const [showGraphModal, setShowGraphModal] = useState(false);
  
  // Team Modal state
  const teamModalOpen = useAppStore((s) => s.teamModalOpen);
  const setTeamModalOpen = useAppStore((s) => s.setTeamModalOpen);
  const selectedAgentIds = useAppStore((s) => s.selectedAgentIds);
  
  // Dynamic chat title state
  const [chatTitle, setChatTitle] = useState("Agentic AI Environment");
  const hasSetTitleRef = useRef(false);

  // Handler for when user sends their first task
  const handleFirstTask = useCallback(async (task: string) => {
    if (hasSetTitleRef.current || !sessionId) return;
    hasSetTitleRef.current = true;
    
    const title = await fetchChatTitle(sessionId, task);
    if (title) {
      setChatTitle(title);
    }
  }, [sessionId]);

  useEffect(() => {
    // Ensure websocket hook initializes
  }, [sessionId]);

  // Refresh suggestions when stage changes (if dataset is mounted)
  useEffect(() => {
    // Skip on initial mount - suggestions will be fetched when dataset is mounted
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return;
    }

    if (sessionId && activeDatasetId && stage) {
      // Fetch suggestions for the new stage
      setSuggestionsLoading(true);
      fetchSuggestedTasks(sessionId, stage)
        .then((tasks) => {
          setSuggestedTasks(tasks);
        })
        .catch((error) => {
          console.error("Error fetching suggestions after stage change:", error);
          setSuggestionsLoading(false);
        });
    }
  }, [stage, sessionId, activeDatasetId, setSuggestedTasks, setSuggestionsLoading]);

  // Handle stage transitions with animation
  const handleStageChange = useCallback((newStage: 1 | 2 | 3 | 4 | 5) => {
    if (newStage !== prevStageRef.current) {
      // First fade out content
      setContentVisible(false);
      
      // After content fades, show transition and change stage
      setTimeout(() => {
        setTransitionStage(newStage);
        setShowStageTransition(true);
        setStage(newStage);
        prevStageRef.current = newStage;
      }, 300);
    }
  }, [setStage]);

  const handleTransitionComplete = useCallback(() => {
    setShowStageTransition(false);
    // Slide content back in after transition ends
    setTimeout(() => {
      setContentVisible(true);
    }, 100);
  }, []);

  const handleNewSession = () => {
    if (stageStatus === "running") return;
    setShowResetConfirm(true);
  };

  const confirmNewSession = async () => {
    setIsResetting(true);
    setShowResetConfirm(false);
    try {
      const oldSessionId = sessionId;
      
      // Create new session first
      const newSessionId = await createSession();
      
      // Reset store state first (this sets sessionId to null, causing WebSocket to disconnect)
      resetStore();
      
      // Set new sessionId - this will trigger WebSocket to reconnect to the new session
      // We do this after resetStore to ensure clean state, then reconnect
      setSessionId(newSessionId);
      
      // Reset old session on backend (non-blocking, don't wait for it)
      if (oldSessionId && oldSessionId !== newSessionId) {
        resetSession(oldSessionId).catch((err) => {
          console.error("Failed to reset old session:", err);
        });
      }
      
      // Reset chat title for new session
      setChatTitle("Agentic AI Environment");
      hasSetTitleRef.current = false;
    } catch (error) {
      console.error("Failed to create new session:", error);
    } finally {
      setIsResetting(false);
    }
  };

  const stageItems: DockItem[] = [
    {
      title: "Stage 1: Reactive",
      icon: <IconNumber1 className="w-full h-full" style={{ color: stage === 1 ? "#3B82F6" : undefined }} />,
      onClick: () => handleStageChange(1),
      active: stage === 1,
      activeColor: "bg-stage1/20 border-stage1/50",
    },
    {
      title: "Stage 2: Single Agent",
      icon: <IconNumber2 className="w-full h-full" style={{ color: stage === 2 ? "#F59E0B" : undefined }} />,
      onClick: () => handleStageChange(2),
      active: stage === 2,
      activeColor: "bg-stage2/20 border-stage2/50",
    },
    {
      title: "Stage 3: HIL Multi-Agent",
      icon: <IconNumber3 className="w-full h-full" style={{ color: stage === 3 ? "#F97316" : undefined }} />,
      onClick: () => handleStageChange(3),
      active: stage === 3,
      activeColor: "bg-stage3/20 border-stage3/50",
    },
    {
      title: "Stage 4: Autonomous",
      icon: <IconNumber4 className="w-full h-full" style={{ color: stage === 4 ? "#EF4444" : undefined }} />,
      onClick: () => handleStageChange(4),
      active: stage === 4,
      activeColor: "bg-stage4/20 border-stage4/50",
    },
    {
      title: "Stage 5: HIL Multi-Agent",
      icon: <IconNumber5 className="w-full h-full" style={{ color: stage === 5 ? "#8B5CF6" : undefined }} />,
      onClick: () => handleStageChange(5),
      active: stage === 5,
      activeColor: "bg-stage5/20 border-stage5/50",
    },
  ];


  // Build dock items with conditional Knowledge Graph button
  const baseDockItems: DockItem[] = [
    {
      title: "Home",
      icon: <IconHome className="w-full h-full" />,
      onClick: () => navigate("/"),
    },
    {
      title: "Dataset",
      icon: <IconDatabase className="w-full h-full" />,
      onClick: () => navigate("/data"),
    },
    {
      title: "Analysis",
      icon: <IconBrain className="w-full h-full" />,
      onClick: () => navigate("/analysis"),
      active: true,
    },
  ];

  // Send set_team via WebSocket
  const sendSetTeam = useCallback((selectedIds: string[]) => {
    send({ type: "set_team", selected_agent_ids: selectedIds });
  }, [send]);

  const dockItems: DockItem[] = [
    ...baseDockItems,
    // Stage selector buttons
    ...stageItems,
    {
      title: isResetting ? "Resetting..." : "New Session",
      icon: <IconRefresh className={`w-full h-full ${isResetting ? "animate-spin" : ""}`} />,
      onClick: handleNewSession,
    },
  ];

  return (
    <div className="relative h-[calc(100vh-32px)] flex flex-col">
      {/* Floating Dock at top */}
      <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50">
        <FloatingDock items={dockItems} />
      </div>

      {/* Mobile dock button */}
      <div className="fixed bottom-4 right-4 z-50 md:hidden">
        <FloatingDock items={dockItems} />
      </div>

      {/* Main content area with slide-out panel */}
      <motion.div 
        className="flex-1 flex mt-20 gap-4 overflow-hidden"
        initial={false}
        animate={{
          opacity: contentVisible ? 1 : 0,
          y: contentVisible ? 0 : 20,
          scale: contentVisible ? 1 : 0.98,
        }}
        transition={{
          duration: contentVisible ? 0.5 : 0.25,
          ease: contentVisible ? [0.22, 1, 0.36, 1] : "easeIn",
        }}
      >
        {/* Chat section - 75% when panel open, full width when closed */}
        <motion.div
          layout
          className="flex flex-col min-w-0"
          style={{ width: agentPanelOpen ? '75%' : '100%' }}
          transition={{ type: "spring", stiffness: 300, damping: 30 }}
        >
          <Card className="p-4 flex-1 flex flex-col min-h-0 overflow-hidden">
            <div className="flex-shrink-0 mb-3 flex items-start justify-between gap-4">
              <div className="overflow-hidden">
                <AnimatePresence mode="wait">
                  <motion.h2
                    key={chatTitle}
                    initial={{ opacity: 0, y: 8, filter: "blur(4px)" }}
                    animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                    exit={{ opacity: 0, y: -8, filter: "blur(4px)" }}
                    transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
                    className="text-xl font-semibold text-white"
                  >
                    {chatTitle}
                  </motion.h2>
                </AnimatePresence>
              </div>
              <div className="flex items-center gap-2">
                {/* Team Avatars - only show for stages 4 and 5 */}
                <AnimatePresence>
                  {(stage === 4 || stage === 5) && (
                    <motion.div
                      initial={{ opacity: 0, x: 20, scale: 0.9 }}
                      animate={{ opacity: 1, x: 0, scale: 1 }}
                      exit={{ opacity: 0, x: 20, scale: 0.9 }}
                      transition={{ type: "spring", stiffness: 400, damping: 25 }}
                    >
                      <TeamAvatars onClick={() => setTeamModalOpen(true)} />
                    </motion.div>
                  )}
                </AnimatePresence>
                
              <div className="flex items-center gap-1">
                {/* Knowledge Graph Button */}
                <button
                  onClick={() => setShowGraphModal(true)}
                  className="relative flex items-center justify-center p-1.5 rounded-md hover:bg-white/5 transition-colors"
                  title="Knowledge Graph"
                >
                  <IconChartDots3 className="w-5 h-5 text-slate-400 hover:text-slate-300 transition-colors" />
                </button>
                {/* Files Button */}
                {sessionId && (
                  <FilesButton sessionId={sessionId} />
                )}
                {/* Export Button */}
                <ExportButton />
                {/* Agent Logs Sidebar Button */}
                <button
                  onClick={toggleAgentPanel}
                  className="relative flex items-center justify-center p-1.5 rounded-md hover:bg-white/5 transition-colors"
                  title="Agent Logs"
                >
                  <IconLayoutSidebar className={`w-5 h-5 transition-colors ${agentPanelOpen ? 'text-emerald-400' : 'text-slate-400 hover:text-slate-300'}`} />
                </button>
                </div>
              </div>
            </div>
            <div className="flex-1 min-h-0">
              <ChatInterface send={send} onFirstTask={handleFirstTask} />
            </div>
          </Card>
        </motion.div>

        {/* Agent Log Panel - 25% width when open */}
        <AnimatePresence mode="wait">
          {agentPanelOpen && (
            <motion.div
              initial={{ width: 0, opacity: 0, x: "100%" }}
              animate={{ width: '25%', opacity: 1, x: 0 }}
              exit={{ width: 0, opacity: 0, x: "100%" }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
              className="flex-shrink-0 overflow-hidden"
            >
              <Card className="h-full w-full relative flex flex-col overflow-hidden">
                <div className="flex-shrink-0 flex items-center justify-between p-4 pb-2">
                  <h3 className="text-lg font-semibold text-white">Agent Activity Log</h3>
                  <button
                    onClick={toggleAgentPanel}
                    className="p-1 rounded-lg hover:bg-white/10 transition-colors"
                  >
                    <IconX className="w-4 h-4 text-slate-400" />
                  </button>
                </div>
                <div className="flex-1 min-h-0 overflow-hidden">
                  <AgentLogPanel />
                </div>
              </Card>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* Reset Session Confirmation Modal */}
      <AnimatePresence>
        {showResetConfirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[250] flex items-center justify-center bg-black/60 backdrop-blur-sm"
            onClick={() => setShowResetConfirm(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-900 border border-slate-700/50 rounded-xl p-6 max-w-sm mx-4 shadow-2xl"
            >
              <h3 className="text-lg font-semibold text-white mb-2">Start New Session?</h3>
              <p className="text-sm text-slate-400 mb-4">
                This will clear all messages, logs, and analysis history. Your uploaded datasets will remain available.
              </p>
              <div className="flex gap-3 justify-end">
                <button
                  onClick={() => setShowResetConfirm(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={confirmNewSession}
                  className="px-4 py-2 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors"
                >
                  Start Fresh
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Stage Transition Animation */}
      <StageTransition
        stage={transitionStage}
        show={showStageTransition}
        onComplete={handleTransitionComplete}
      />

      {/* Knowledge Graph Modal */}
      <KnowledgeGraphModal
        isOpen={showGraphModal}
        onClose={() => setShowGraphModal(false)}
      />

      {/* Team Selection Modal */}
      <TeamModal
        isOpen={teamModalOpen}
        onClose={() => setTeamModalOpen(false)}
        sessionId={sessionId}
        sendSetTeam={sendSetTeam}
      />
    </div>
  );
};
