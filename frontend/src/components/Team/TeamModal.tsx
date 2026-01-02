import { useEffect, useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Search, Check, Globe, Code, FileSearch, Users2, Image, Lock } from "lucide-react";
import { useAppStore } from "../../stores/appStore";
import { fetchAgentPool, fetchTeamSelection, saveTeamSelection } from "../../utils/api";
import type { AgentPoolItem } from "../../types";

interface TeamModalProps {
  isOpen: boolean;
  onClose: () => void;
  sessionId: string | null;
  sendSetTeam?: (selectedAgentIds: string[]) => void;
}

// Skill definitions for each agent type
const AGENT_SKILLS: Record<string, { label: string; value: number }[]> = {
  manager: [
    { label: "Coordination", value: 95 },
    { label: "Planning", value: 90 },
    { label: "Decision Making", value: 85 },
  ],
  researcher: [
    { label: "Research", value: 95 },
    { label: "Analysis", value: 80 },
    { label: "Source Eval", value: 90 },
  ],
  analyst: [
    { label: "Statistics", value: 95 },
    { label: "Python", value: 90 },
    { label: "Data Viz", value: 75 },
  ],
  visualizer: [
    { label: "Visualization", value: 95 },
    { label: "Design", value: 90 },
    { label: "Storytelling", value: 85 },
  ],
  graphic_artist: [
    { label: "Illustration", value: 95 },
    { label: "Creativity", value: 92 },
    { label: "Style", value: 90 },
  ],
  engineer: [
    { label: "Coding", value: 95 },
    { label: "Debugging", value: 90 },
    { label: "Optimization", value: 85 },
  ],
  writer: [
    { label: "Writing", value: 95 },
    { label: "Editing", value: 90 },
    { label: "Clarity", value: 92 },
  ],
  critic: [
    { label: "Review", value: 95 },
    { label: "Quality", value: 92 },
    { label: "Feedback", value: 88 },
  ],
  strategist: [
    { label: "Strategy", value: 95 },
    { label: "Business", value: 90 },
    { label: "Insights", value: 88 },
  ],
  domain_expert: [
    { label: "Domain", value: 95 },
    { label: "Context", value: 90 },
    { label: "Validation", value: 85 },
  ],
  assistant: [
    { label: "Versatility", value: 90 },
    { label: "Support", value: 95 },
    { label: "Adaptability", value: 88 },
  ],
};

// Agent colors matching the backend
const AGENT_COLORS: Record<string, string> = {
  manager: "#3B82F6",
  researcher: "#10B981",
  analyst: "#F59E0B",
  visualizer: "#8B5CF6",
  graphic_artist: "#E91E63",
  engineer: "#EC4899",
  writer: "#06B6D4",
  critic: "#EF4444",
  strategist: "#F97316",
  domain_expert: "#84CC16",
  assistant: "#64748B",
};

const TOOL_CONFIG: Record<string, { icon: typeof Globe; label: string }> = {
  web_search: { icon: Globe, label: "Web" },
  code_interpreter: { icon: Code, label: "Code" },
  file_search: { icon: FileSearch, label: "Files" },
  image_generation: { icon: Image, label: "Images" },
};

// Minimal skill bar component matching Welcome page style
const SkillBar = ({ label, value, color, delay = 0 }: { label: string; value: number; color: string; delay?: number }) => (
  <div className="space-y-0.5">
    <div className="flex justify-between text-[9px]">
      <span className="text-slate-500 font-mono uppercase tracking-wider">{label}</span>
      <span className="text-slate-400 font-mono">{value}%</span>
    </div>
    <div className="h-0.5 bg-white/5 rounded-full overflow-hidden">
      <motion.div
        className="h-full rounded-full"
        style={{ backgroundColor: color }}
        initial={{ width: 0 }}
        animate={{ width: `${value}%` }}
        transition={{ duration: 0.8, delay, ease: "easeOut" }}
      />
    </div>
  </div>
);

// Staggered animation variants
const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.03, delayChildren: 0.05 },
  },
};

const cardVariants = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: "spring" as const, stiffness: 500, damping: 30 },
  },
};

function AgentCard({
  agent,
  isSelected,
  onToggle,
  isLocked = false,
}: {
  agent: AgentPoolItem;
  isSelected: boolean;
  onToggle: () => void;
  isLocked?: boolean;
}) {
  const color = AGENT_COLORS[agent.id] || agent.color;
  const skills = AGENT_SKILLS[agent.id] || [];

  return (
    <motion.button
      variants={cardVariants}
      onClick={isLocked ? undefined : onToggle}
      whileHover={isLocked ? {} : { y: -1 }}
      whileTap={isLocked ? {} : { scale: 0.99 }}
      className={`group relative p-3 rounded-xl text-left transition-all duration-200
        ${isLocked
          ? "bg-white/10 border-2 cursor-default"
          : isSelected
            ? "bg-white/10 border-2"
            : "bg-white/[0.02] border border-white/5 hover:bg-white/[0.04] hover:border-white/10"
        }`}
      style={{ borderColor: (isSelected || isLocked) ? color : undefined }}
    >
      {/* Selection indicator - locked or selected */}
      <motion.div
        initial={false}
        animate={{ scale: (isSelected || isLocked) ? 1 : 0 }}
        className="absolute top-2 right-2 w-4 h-4 rounded-full flex items-center justify-center"
        style={{ backgroundColor: color }}
      >
        {isLocked ? (
          <Lock className="w-2 h-2 text-white" strokeWidth={3} />
        ) : (
          <Check className="w-2.5 h-2.5 text-white" strokeWidth={3} />
        )}
      </motion.div>

      {/* Unselected indicator */}
      {!isSelected && !isLocked && (
        <div className="absolute top-2 right-2 w-4 h-4 rounded-full border border-white/10 group-hover:border-white/20 transition-colors" />
      )}

      {/* Header: Avatar + Name */}
      <div className="flex items-start gap-2.5 mb-2">
        <div
          className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 text-lg"
          style={{ backgroundColor: `${color}20` }}
        >
          {agent.icon}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span
              className="text-[9px] font-mono px-1 py-0.5 rounded"
              style={{ backgroundColor: `${color}15`, color }}
            >
              {agent.id.toUpperCase().slice(0, 3)}
        </span>
            <h3 className="text-xs font-medium text-white truncate">{agent.display_name}</h3>
          </div>
          <p className="text-[10px] text-slate-500 truncate">{agent.role}</p>
        </div>
      </div>

      {/* Personality */}
      <p className="text-[10px] text-slate-400 line-clamp-2 leading-relaxed mb-2">
        {agent.personality}
      </p>

      {/* Skills */}
      <div className="space-y-1.5 mb-2">
        {skills.map((skill, i) => (
          <SkillBar
            key={skill.label}
            label={skill.label}
            value={skill.value}
            color={color}
            delay={i * 0.05}
          />
        ))}
      </div>

      {/* Tools */}
      {agent.tools.length > 0 && (
        <div className="flex flex-wrap gap-1 pt-1.5 border-t border-white/5">
          {agent.tools.map((tool) => {
            const config = TOOL_CONFIG[tool];
            if (!config) return null;
            const ToolIcon = config.icon;
            return (
              <span
                key={tool}
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-mono bg-white/5 text-slate-400"
              >
                <ToolIcon className="w-2.5 h-2.5" />
                {config.label}
              </span>
            );
          })}
        </div>
      )}
    </motion.button>
  );
}

// Selected team preview
function SelectedTeamPreview({
  selectedAgents,
  onRemove,
  lockedIds = [],
}: {
  selectedAgents: AgentPoolItem[];
  onRemove: (id: string) => void;
  lockedIds?: string[];
}) {
  if (selectedAgents.length === 0) return null;

  return (
    <div className="flex items-center gap-2">
      <div className="flex -space-x-2">
        <AnimatePresence mode="popLayout">
          {selectedAgents.slice(0, 6).map((agent) => {
            const color = AGENT_COLORS[agent.id] || agent.color;
            const isLocked = lockedIds.includes(agent.id);
            return (
              <motion.button
                key={agent.id}
                layout
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8, transition: { duration: 0.1 } }}
                whileHover={isLocked ? {} : { scale: 1.15, zIndex: 10 }}
                onClick={isLocked ? undefined : () => onRemove(agent.id)}
                className={`relative w-7 h-7 rounded-full flex items-center justify-center text-sm ring-2 ring-[#0a0f1a] ${isLocked ? "cursor-default" : "cursor-pointer"}`}
                style={{ backgroundColor: color }}
                title={isLocked ? `${agent.display_name} (Required)` : `Remove ${agent.display_name}`}
              >
                {agent.icon}
                {isLocked && (
                  <div className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-slate-800 rounded-full flex items-center justify-center">
                    <Lock className="w-1.5 h-1.5 text-white" />
                  </div>
                )}
              </motion.button>
            );
          })}
        </AnimatePresence>
        {selectedAgents.length > 6 && (
          <div className="w-7 h-7 rounded-full flex items-center justify-center bg-zinc-700 ring-2 ring-[#0a0f1a]">
            <span className="text-[9px] font-mono text-white">+{selectedAgents.length - 6}</span>
          </div>
        )}
      </div>
      <span className="text-[10px] font-mono text-slate-500">{selectedAgents.length} selected</span>
    </div>
  );
}

export function TeamModal({ isOpen, onClose, sessionId, sendSetTeam }: TeamModalProps) {
  const {
    agentPool,
    setAgentPool,
    selectedAgentIds,
    setSelectedAgentIds,
    toggleAgentSelection,
  } = useAppStore();

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Manager is always required and locked
  const LOCKED_AGENT_IDS = ["manager"];

  // Fetch agent pool and team selection on mount
  useEffect(() => {
    if (isOpen && agentPool.length === 0) {
      setLoading(true);
      fetchAgentPool()
        .then((response) => {
          setAgentPool(response.agents);
          // Always ensure manager is selected, don't auto-select others
          if (selectedAgentIds.length === 0) {
            setSelectedAgentIds(LOCKED_AGENT_IDS);
          } else if (!selectedAgentIds.includes("manager")) {
            // If selection exists but no manager, add it
            setSelectedAgentIds(["manager", ...selectedAgentIds]);
          }
        })
        .finally(() => setLoading(false));
    }
  }, [isOpen, agentPool.length, selectedAgentIds.length, setAgentPool, setSelectedAgentIds]);

  // Load session-specific team selection
  useEffect(() => {
    if (isOpen && sessionId) {
      fetchTeamSelection(sessionId).then((selection) => {
        if (selection.selected_agent_ids.length > 0) {
          // Ensure manager is always included
          const ids = selection.selected_agent_ids.includes("manager")
            ? selection.selected_agent_ids
            : ["manager", ...selection.selected_agent_ids];
          setSelectedAgentIds(ids);
        }
      });
    }
  }, [isOpen, sessionId, setSelectedAgentIds]);

  // Custom toggle that prevents unlocking manager
  const handleToggleAgent = (agentId: string) => {
    if (LOCKED_AGENT_IDS.includes(agentId)) return;
    toggleAgentSelection(agentId);
  };

  // Filter agents by search query
  const filteredAgents = useMemo(() => {
    return agentPool.filter(
    (agent) =>
      agent.display_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      agent.role.toLowerCase().includes(searchQuery.toLowerCase()) ||
      agent.personality.toLowerCase().includes(searchQuery.toLowerCase())
  );
  }, [agentPool, searchQuery]);

  // Get selected agents
  const selectedAgents = useMemo(() => {
    return agentPool.filter((a) => selectedAgentIds.includes(a.id));
  }, [agentPool, selectedAgentIds]);

  // Save selection
  const handleSave = async () => {
    if (!sessionId) return;
    setSaving(true);
    try {
      await saveTeamSelection(sessionId, selectedAgentIds);
      if (sendSetTeam) {
        sendSetTeam(selectedAgentIds);
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50"
          />

          {/* Modal */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 5 }}
            transition={{ type: "spring", damping: 30, stiffness: 500 }}
            className="fixed inset-6 md:inset-10 lg:inset-16 z-50 flex flex-col overflow-hidden rounded-2xl bg-[#0a0f1a] border border-white/5"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/5">
              <div className="flex items-center gap-3">
                <div
                  className="p-1.5 rounded-lg"
                  style={{ backgroundColor: "rgba(139, 92, 246, 0.1)" }}
                >
                  <Users2 className="w-4 h-4 text-purple-400" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-medium text-white">Assemble Team</h2>
                    <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-white/5 text-slate-500 uppercase tracking-wider">
                      Stage 4
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500">
                    Select AI specialists for multi-agent analysis
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-1.5 rounded-lg hover:bg-white/5 text-slate-500 hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Search + Selection */}
            <div className="flex items-center gap-3 px-4 py-2.5 border-b border-white/5">
              <div className="relative flex-1 max-w-xs">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-500" />
                <input
                  type="text"
                  placeholder="Search agents..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-7 pr-3 py-1.5 text-xs bg-white/[0.02] border border-white/5 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-white/10 transition-colors"
                />
              </div>
              <SelectedTeamPreview selectedAgents={selectedAgents} onRemove={handleToggleAgent} lockedIds={LOCKED_AGENT_IDS} />
            </div>

            {/* Agent grid */}
            <div className="flex-1 overflow-y-auto px-4 py-3">
              {loading ? (
                <div className="flex flex-col items-center justify-center h-full gap-2">
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                    className="w-5 h-5 rounded-full border-2 border-purple-500 border-t-transparent"
                  />
                  <span className="text-[10px] text-slate-500">Loading agents...</span>
                </div>
              ) : filteredAgents.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-slate-500">
                  <Users2 className="w-8 h-8 mb-2 opacity-30" />
                  <p className="text-xs">No agents found</p>
                </div>
              ) : (
                <motion.div
                  variants={containerVariants}
                  initial="hidden"
                  animate="visible"
                  className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5"
                >
                  {filteredAgents.map((agent) => (
                    <AgentCard
                      key={agent.id}
                      agent={agent}
                      isSelected={selectedAgentIds.includes(agent.id)}
                      onToggle={() => handleToggleAgent(agent.id)}
                      isLocked={LOCKED_AGENT_IDS.includes(agent.id)}
                    />
                  ))}
                </motion.div>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between px-4 py-2.5 border-t border-white/5 bg-white/[0.01]">
              <p className="text-[10px] text-slate-600 max-w-md">
                <span className="text-purple-400">Tip:</span> Manager is required. Select specialists to add to your team.
              </p>
              <div className="flex gap-2">
                <button
                  onClick={onClose}
                  className="px-3 py-1.5 rounded-lg text-xs border border-white/5 text-slate-400 hover:bg-white/5 hover:text-white transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  disabled={saving || selectedAgentIds.length === 0}
                  className="px-4 py-1.5 rounded-lg text-xs bg-purple-600 text-white hover:bg-purple-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-1.5"
                >
                  {saving ? (
                    <>
                      <motion.div
                        animate={{ rotate: 360 }}
                        transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                        className="w-3 h-3 rounded-full border border-white border-t-transparent"
                      />
                      Saving
                    </>
                  ) : (
                    <>
                      <Check className="w-3 h-3" />
                      Confirm
                    </>
                  )}
                </button>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

export default TeamModal;
