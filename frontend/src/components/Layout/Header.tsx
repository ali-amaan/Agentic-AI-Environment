import { useState } from "react";
import { useAppStore } from "../../stores/appStore";
import { createSession, resetSession } from "../../utils/api";

const stageColors: Record<number, string> = {
  1: "text-stage1",
  2: "text-stage2",
  3: "text-stage3",
  4: "text-stage4",
  5: "text-stage5",
};

export const Header = () => {
  const stage = useAppStore((s) => s.stage);
  const sessionId = useAppStore((s) => s.sessionId);
  const resetStore = useAppStore((s) => s.resetSession);
  const setSessionId = useAppStore((s) => s.setSessionId);
  const stageStatus = useAppStore((s) => s.stageStatus);
  
  const [isResetting, setIsResetting] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const handleNewSession = async () => {
    if (stageStatus === "running") {
      // Don't allow reset while a stage is running
      return;
    }
    setShowConfirm(true);
  };

  const confirmNewSession = async () => {
    setIsResetting(true);
    setShowConfirm(false);
    try {
      // Reset the backend session if we have one
      if (sessionId) {
        await resetSession(sessionId);
      }
      // Create a new session
      const newSessionId = await createSession();
      // Reset the store and set new session
      resetStore();
      setSessionId(newSessionId);
    } catch (error) {
      console.error("Failed to create new session:", error);
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <header className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-slate-900/40 backdrop-blur-lg sticky top-0 z-20">
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Agentic Autonomy Lab</p>
        <h1 className="text-lg font-semibold text-white">Real-time Multi-Stage Demo</h1>
      </div>
      
      <div className="flex items-center gap-3">
        {/* New Session Button */}
        <button
          onClick={handleNewSession}
          disabled={isResetting || stageStatus === "running"}
          className={`
            flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium
            transition-all border
            ${stageStatus === "running" 
              ? "bg-slate-800/50 text-slate-500 border-slate-700/50 cursor-not-allowed" 
              : "bg-slate-800/80 text-slate-300 border-slate-700/50 hover:bg-slate-700/80 hover:text-white hover:border-slate-600/50"
            }
          `}
        >
          {isResetting ? (
            <>
              <svg className="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
              Resetting...
            </>
          ) : (
            <>
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              New Session
            </>
          )}
        </button>

        {/* Stage Badge */}
        <span className={`px-3 py-1 rounded-full bg-white/5 border border-white/10 text-sm font-semibold ${stageColors[stage]}`}>
          Stage {stage}
        </span>
      </div>

      {/* Confirmation Modal */}
      {showConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700/50 rounded-xl p-6 max-w-sm mx-4 shadow-2xl">
            <h3 className="text-lg font-semibold text-white mb-2">Start New Session?</h3>
            <p className="text-sm text-slate-400 mb-4">
              This will clear all messages, logs, and analysis history. Your uploaded datasets will remain available.
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setShowConfirm(false)}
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
          </div>
        </div>
      )}
    </header>
  );
};
