import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  IconX,
  IconChartBar,
  IconClock,
  IconBolt,
  IconApi,
  IconTool,
  IconBrain,
  IconChevronDown,
  IconChevronUp,
  IconExternalLink,
  IconBook,
  IconFlask,
  IconInfoCircle,
  IconTrash,
} from "@tabler/icons-react";
import { useAppStore } from "../../stores/appStore";
import { useShallow } from "zustand/react/shallow";
import { 
  RESEARCH_CITATIONS, 
  calculateProductivity, 
  formatProductivityDuration as formatDuration 
} from "../../utils/productivity";

type Props = {
  isOpen: boolean;
  onClose: () => void;
};

// Animated stat card component
const StatCard = ({
  icon,
  label,
  value,
  subValue,
  color,
  delay = 0,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  subValue?: string;
  color: string;
  delay?: number;
}) => (
  <motion.div
    initial={{ opacity: 0, y: 20, scale: 0.95 }}
    animate={{ opacity: 1, y: 0, scale: 1 }}
    transition={{ duration: 0.4, delay, ease: [0.16, 1, 0.3, 1] }}
    className={`relative overflow-hidden rounded-xl border p-4 ${color}`}
  >
    <div className="flex items-start gap-3">
      <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-white/10">
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs text-white/60 uppercase tracking-wide">{label}</p>
        <motion.p 
          className="text-xl font-bold text-white mt-0.5"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3, delay: delay + 0.2 }}
        >
          {value}
        </motion.p>
        {subValue && (
          <p className="text-xs text-white/50 mt-0.5">{subValue}</p>
        )}
      </div>
    </div>
    {/* Animated gradient overlay */}
    <motion.div
      className="absolute inset-0 opacity-20"
      initial={{ x: "-100%" }}
      animate={{ x: "200%" }}
      transition={{ duration: 2, delay: delay + 0.5, ease: "easeInOut" }}
      style={{
        background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.3), transparent)",
      }}
    />
  </motion.div>
);

// Expandable citation component
const CitationCard = ({
  citation,
  delay,
}: {
  citation: typeof RESEARCH_CITATIONS[0];
  delay: number;
}) => {
  const [expanded, setExpanded] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.4, delay, ease: [0.16, 1, 0.3, 1] }}
      className="bg-white/[0.03] border border-white/5 rounded-lg overflow-hidden"
    >
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center gap-3 p-3 text-left hover:bg-white/[0.02] transition-colors"
      >
        <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-blue-500/10 text-blue-400">
          <IconBook className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium text-white truncate">
            {citation.authors.split(",")[0]} et al. ({citation.year})
          </p>
          <p className="text-[10px] text-slate-500">{citation.journal}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono text-emerald-400">
            +{((citation.multiplier - 1) * 100).toFixed(0)}%
          </span>
          {expanded ? (
            <IconChevronUp className="w-4 h-4 text-slate-500" />
          ) : (
            <IconChevronDown className="w-4 h-4 text-slate-500" />
          )}
        </div>
      </button>
      
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="px-3 pb-3 space-y-2">
              <p className="text-xs text-slate-300 font-medium">{citation.title}</p>
              <p className="text-xs text-slate-400 leading-relaxed">{citation.finding}</p>
              <a
                href={citation.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[10px] text-blue-400 hover:text-blue-300 transition-colors"
              >
                <IconExternalLink className="w-3 h-3" />
                Read paper
              </a>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

// Animated productivity formula display
const ProductivityFormula = ({ weightedMultiplier }: { weightedMultiplier: number }) => {
  const [showBreakdown, setShowBreakdown] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4, delay: 0.6 }}
      className="bg-gradient-to-br from-slate-800/50 to-slate-900/50 border border-white/5 rounded-xl p-4"
    >
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <IconFlask className="w-4 h-4 text-violet-400" />
          <h4 className="text-sm font-semibold text-white">How We Calculate This</h4>
        </div>
        <button
          onClick={() => setShowBreakdown(!showBreakdown)}
          className="text-xs text-slate-400 hover:text-white transition-colors flex items-center gap-1"
        >
          {showBreakdown ? "Hide" : "Show"} methodology
          {showBreakdown ? (
            <IconChevronUp className="w-3.5 h-3.5" />
          ) : (
            <IconChevronDown className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {/* Formula display */}
      <div className="flex items-center justify-center gap-2 py-4 bg-black/20 rounded-lg mb-3">
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.8 }}
          className="text-center"
        >
          <p className="text-xs text-slate-500 mb-1">Human Equivalent</p>
          <p className="text-lg font-mono text-white">T<sub>human</sub></p>
        </motion.div>
        <motion.span
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.9 }}
          className="text-xl text-slate-500"
        >
          =
        </motion.span>
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 1.0 }}
          className="text-center"
        >
          <p className="text-xs text-slate-500 mb-1">AI Time</p>
          <p className="text-lg font-mono text-emerald-400">T<sub>ai</sub></p>
        </motion.div>
        <motion.span
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.1 }}
          className="text-xl text-slate-500"
        >
          ×
        </motion.span>
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 1.2 }}
          className="text-center"
        >
          <p className="text-xs text-slate-500 mb-1">Multiplier</p>
          <p className="text-lg font-mono text-violet-400">{weightedMultiplier.toFixed(2)}×</p>
        </motion.div>
      </div>

      <AnimatePresence>
        {showBreakdown && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="overflow-hidden"
          >
            <div className="space-y-3 pt-3 border-t border-white/5">
              <div className="flex items-start gap-2">
                <IconInfoCircle className="w-4 h-4 text-slate-500 mt-0.5 flex-shrink-0" />
                <p className="text-xs text-slate-400 leading-relaxed">
                  The multiplier ({weightedMultiplier.toFixed(2)}×) is derived from peer-reviewed research 
                  on AI-assisted productivity. We use a weighted average of findings from Harvard Business School, 
                  NBER, and GitHub studies, accounting for different task types.
                </p>
              </div>
              
              <div className="bg-black/20 rounded-lg p-3 space-y-2">
                <p className="text-xs text-slate-300 font-medium">Weighted Formula:</p>
                <div className="font-mono text-xs space-y-1">
                  <p className="text-slate-400">
                    <span className="text-blue-400">40%</span> × Dell'Acqua ({(RESEARCH_CITATIONS[0].multiplier).toFixed(2)}×) = 
                    <span className="text-emerald-400"> {(0.4 * RESEARCH_CITATIONS[0].multiplier).toFixed(3)}</span>
                  </p>
                  <p className="text-slate-400">
                    <span className="text-blue-400">30%</span> × Brynjolfsson ({(RESEARCH_CITATIONS[1].multiplier).toFixed(2)}×) = 
                    <span className="text-emerald-400"> {(0.3 * RESEARCH_CITATIONS[1].multiplier).toFixed(3)}</span>
                  </p>
                  <p className="text-slate-400">
                    <span className="text-blue-400">30%</span> × Peng ({(RESEARCH_CITATIONS[2].multiplier).toFixed(2)}×) = 
                    <span className="text-emerald-400"> {(0.3 * RESEARCH_CITATIONS[2].multiplier).toFixed(3)}</span>
                  </p>
                  <div className="border-t border-white/10 pt-1 mt-1">
                    <p className="text-white">
                      Total = <span className="text-violet-400 font-bold">{weightedMultiplier.toFixed(3)}×</span>
                    </p>
                  </div>
                </div>
              </div>
              
              <p className="text-[10px] text-slate-500 italic">
                Note: Actual productivity gains vary based on task complexity, user expertise, and domain. 
                These estimates are based on controlled studies and may differ from individual experiences.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

export const TelemetryModal = ({ isOpen, onClose }: Props) => {
  const { telemetry, messages, removeStageRuns } = useAppStore(
    useShallow((s) => ({
      telemetry: s.telemetry,
      messages: s.messages,
      removeStageRuns: s.removeStageRuns,
    }))
  );

  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());

  const productivity = useMemo(() => {
    return calculateProductivity(telemetry.stageRuns);
  }, [telemetry.stageRuns]);

  const sessionDuration = useMemo(() => {
    return Date.now() - telemetry.sessionStartedAt;
  }, [telemetry.sessionStartedAt]);

  const toggleSelection = (index: number) => {
    setSelectedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIndices.size === telemetry.stageRuns.length) {
      setSelectedIndices(new Set());
    } else {
      setSelectedIndices(new Set(telemetry.stageRuns.map((_, i) => i)));
    }
  };

  const handleDiscardSelected = () => {
    if (selectedIndices.size === 0) return;
    removeStageRuns(Array.from(selectedIndices));
    setSelectedIndices(new Set());
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="fixed inset-0 z-[250] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-[85vw] max-w-5xl h-[85vh] bg-slate-900/95 border border-white/10 rounded-2xl shadow-2xl overflow-hidden flex flex-col"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
              <div className="flex items-center gap-3">
                <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br from-violet-500/20 to-blue-500/20 border border-violet-500/20">
                  <IconChartBar className="w-5 h-5 text-violet-400" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-white">Session Telemetry</h2>
                  <p className="text-sm text-slate-400">
                    Usage stats & productivity insights
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-lg hover:bg-white/5 transition-colors"
                aria-label="Close"
              >
                <IconX className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-5 space-y-6 scrollbar-chat-hover">
              {/* Quick Stats Grid */}
              <section>
                <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-3">
                  Session Overview
                </h3>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <StatCard
                    icon={<IconClock className="w-5 h-5 text-blue-400" />}
                    label="Session Duration"
                    value={formatDuration(sessionDuration)}
                    color="bg-blue-500/10 border-blue-500/20"
                    delay={0}
                  />
                  <StatCard
                    icon={<IconBrain className="w-5 h-5 text-violet-400" />}
                    label="Stage Runs"
                    value={telemetry.stageRuns.length}
                    subValue={`${messages.length} messages`}
                    color="bg-violet-500/10 border-violet-500/20"
                    delay={0.1}
                  />
                  <StatCard
                    icon={<IconTool className="w-5 h-5 text-amber-400" />}
                    label="Tool Calls"
                    value={telemetry.totalToolCalls}
                    color="bg-amber-500/10 border-amber-500/20"
                    delay={0.2}
                  />
                  <StatCard
                    icon={<IconApi className="w-5 h-5 text-emerald-400" />}
                    label="API Calls"
                    value={telemetry.totalApiCalls}
                    color="bg-emerald-500/10 border-emerald-500/20"
                    delay={0.3}
                  />
                </div>
              </section>

              {/* Productivity Section */}
              {productivity.aiTimeMs > 0 && (
                <section>
                  <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-3">
                    Productivity Insights
                  </h3>
                  
                  {/* Time comparison visualization */}
                  <div className="bg-gradient-to-r from-emerald-500/5 via-transparent to-violet-500/5 border border-white/5 rounded-xl p-4 mb-4">
                    <div className="flex items-center justify-between mb-4">
                      <div className="text-center">
                        <p className="text-xs text-slate-500 mb-1">AI Time</p>
                        <motion.p
                          className="text-2xl font-bold text-emerald-400"
                          initial={{ opacity: 0, scale: 0.8 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={{ delay: 0.4 }}
                        >
                          {formatDuration(productivity.aiTimeMs)}
                        </motion.p>
                      </div>
                      <div className="flex-1 px-4">
                        <div className="relative h-8">
                          {/* AI bar */}
                          <motion.div
                            className="absolute top-0 left-0 h-3 bg-emerald-500/30 border border-emerald-500/50 rounded"
                            initial={{ width: 0 }}
                            animate={{ width: "40%" }}
                            transition={{ duration: 0.8, delay: 0.5 }}
                          />
                          {/* Human equivalent bar */}
                          <motion.div
                            className="absolute bottom-0 left-0 h-3 bg-violet-500/30 border border-violet-500/50 rounded"
                            initial={{ width: 0 }}
                            animate={{ width: "100%" }}
                            transition={{ duration: 0.8, delay: 0.7 }}
                          />
                        </div>
                      </div>
                      <div className="text-center">
                        <p className="text-xs text-slate-500 mb-1">Human Equivalent</p>
                        <motion.p
                          className="text-2xl font-bold text-violet-400"
                          initial={{ opacity: 0, scale: 0.8 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={{ delay: 0.6 }}
                        >
                          {formatDuration(productivity.estimatedHumanTimeMs)}
                        </motion.p>
                      </div>
                    </div>
                    
                    {/* Time saved highlight */}
                    <motion.div
                      className="flex items-center justify-center gap-3 py-3 bg-emerald-500/10 rounded-lg"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.8 }}
                    >
                      <IconBolt className="w-5 h-5 text-emerald-400" />
                      <p className="text-sm text-white">
                        Estimated time saved: <span className="font-bold text-emerald-400">{formatDuration(productivity.timeSavedMs)}</span>
                      </p>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-xs font-bold text-emerald-400">
                        +{productivity.productivityGain.toFixed(0)}%
                      </span>
                    </motion.div>
                  </div>

                  {/* Formula explanation */}
                  <ProductivityFormula weightedMultiplier={productivity.weightedMultiplier} />
                </section>
              )}

              {/* Research Citations */}
              <section>
                <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-3">
                  Research Sources
                </h3>
                <div className="space-y-2">
                  {RESEARCH_CITATIONS.map((citation, i) => (
                    <CitationCard key={citation.id} citation={citation} delay={0.1 * i} />
                  ))}
                </div>
              </section>

              {/* Stage breakdown if there are runs */}
              {productivity.stageBreakdown.length > 0 && (
                <section>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wide">
                      Stage Breakdown
                    </h3>
                    {selectedIndices.size > 0 && (
                      <motion.button
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        onClick={handleDiscardSelected}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-lg hover:bg-rose-500/20 transition-colors"
                      >
                        <IconTrash className="w-3.5 h-3.5" />
                        Discard ({selectedIndices.size})
                      </motion.button>
                    )}
                  </div>
                  <div className="bg-white/[0.02] border border-white/5 rounded-xl overflow-hidden">
                    <div className="grid grid-cols-5 gap-4 p-3 border-b border-white/5 text-xs font-medium text-slate-400">
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={selectedIndices.size === telemetry.stageRuns.length && telemetry.stageRuns.length > 0}
                          onChange={toggleSelectAll}
                          className="w-3.5 h-3.5 rounded border-slate-600 bg-slate-800 text-violet-500 focus:ring-violet-500/50 focus:ring-offset-0 cursor-pointer"
                        />
                        Stage
                      </span>
                      <span className="text-right">AI Time</span>
                      <span className="text-right">Human Equiv.</span>
                      <span className="text-right">Saved</span>
                      <span className="text-right">Started</span>
                    </div>
                    {productivity.stageBreakdown.map((stage, i) => (
                      <motion.div
                        key={i}
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.1 * i }}
                        className={`grid grid-cols-5 gap-4 p-3 border-b border-white/5 last:border-b-0 text-xs cursor-pointer transition-colors ${
                          selectedIndices.has(i) ? "bg-violet-500/10" : "hover:bg-white/[0.02]"
                        }`}
                        onClick={() => toggleSelection(i)}
                      >
                        <span className="text-white font-medium flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={selectedIndices.has(i)}
                            onChange={() => toggleSelection(i)}
                            onClick={(e) => e.stopPropagation()}
                            className="w-3.5 h-3.5 rounded border-slate-600 bg-slate-800 text-violet-500 focus:ring-violet-500/50 focus:ring-offset-0 cursor-pointer"
                          />
                          Stage {stage.stage}
                        </span>
                        <span className="text-right text-emerald-400">{formatDuration(stage.aiTime)}</span>
                        <span className="text-right text-violet-400">{formatDuration(stage.humanEquivalent)}</span>
                        <span className="text-right text-slate-300">{formatDuration(stage.saved)}</span>
                        <span className="text-right text-slate-500">
                          {telemetry.stageRuns[i]?.startedAt 
                            ? new Date(telemetry.stageRuns[i].startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                            : '-'}
                        </span>
                      </motion.div>
                    ))}
                  </div>
                </section>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between px-5 py-3 border-t border-white/5 bg-white/[0.01]">
              <p className="text-xs text-slate-500">
                Telemetry is session-scoped and resets on new session
              </p>
              <button
                onClick={onClose}
                className="px-4 py-2 text-sm text-slate-400 hover:text-white transition-colors"
              >
                Close
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

