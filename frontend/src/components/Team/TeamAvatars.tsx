import { motion } from "framer-motion";
import { Users, Plus } from "lucide-react";
import { useAppStore } from "../../stores/appStore";

interface TeamAvatarsProps {
  onClick: () => void;
}

// Agent solid colors matching the modal
const AGENT_COLORS: Record<string, string> = {
  manager: "#3B82F6",
  researcher: "#10B981",
  analyst: "#F59E0B",
  visualizer: "#8B5CF6",
  engineer: "#EC4899",
  writer: "#06B6D4",
  critic: "#EF4444",
  strategist: "#F97316",
  domain_expert: "#84CC16",
  assistant: "#64748B",
};

export function TeamAvatars({ onClick }: TeamAvatarsProps) {
  const agentPool = useAppStore((s) => s.agentPool);
  const selectedAgentIds = useAppStore((s) => s.selectedAgentIds);

  const selectedAgents = agentPool.filter((a) => selectedAgentIds.includes(a.id));
  const maxVisible = 4;
  const visibleAgents = selectedAgents.slice(0, maxVisible);
  const overflowCount = selectedAgents.length - maxVisible;

  if (selectedAgents.length === 0) {
    return (
      <motion.button
        onClick={onClick}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-zinc-800/60 border border-zinc-700/50 hover:border-zinc-600 hover:bg-zinc-700/60 transition-all cursor-pointer"
        title="Build your team"
      >
        <Users className="w-4 h-4 text-zinc-400" />
        <span className="text-sm text-zinc-400">Build Team</span>
        <Plus className="w-3 h-3 text-zinc-500" />
      </motion.button>
    );
  }

  return (
    <motion.button
      onClick={onClick}
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      className="flex items-center gap-2 px-2 py-1 rounded-lg bg-zinc-800/40 border border-zinc-700/30 hover:border-indigo-500/50 hover:bg-zinc-800/60 transition-all cursor-pointer group"
      title={`Team: ${selectedAgents.map(a => a.display_name).join(", ")}`}
    >
      {/* Avatar stack */}
      <div className="flex -space-x-2">
        {visibleAgents.map((agent, index) => {
          const color = AGENT_COLORS[agent.id] || agent.color;
          return (
            <motion.div
              key={agent.id}
              initial={{ opacity: 0, scale: 0.8, x: -10 }}
              animate={{ opacity: 1, scale: 1, x: 0 }}
              transition={{ delay: index * 0.05, type: "spring" as const, stiffness: 400, damping: 25 }}
              className="relative w-7 h-7 rounded-full flex items-center justify-center text-sm shadow-lg ring-2 ring-zinc-900 group-hover:ring-zinc-800 transition-all"
              style={{ zIndex: maxVisible - index, backgroundColor: color }}
            >
              {agent.icon}
            </motion.div>
          );
        })}
        {overflowCount > 0 && (
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            className="relative w-7 h-7 rounded-full bg-zinc-700 flex items-center justify-center text-white text-[10px] font-medium shadow-lg ring-2 ring-zinc-900"
            style={{ zIndex: 0 }}
          >
            +{overflowCount}
          </motion.div>
        )}
      </div>

      {/* Team label */}
      <div className="flex flex-col items-start">
        <span className="text-[10px] uppercase tracking-wider text-zinc-500 leading-none">Team</span>
        <span className="text-xs text-zinc-300 leading-tight">
          {selectedAgents.length} member{selectedAgents.length !== 1 ? "s" : ""}
        </span>
      </div>
    </motion.button>
  );
}

export default TeamAvatars;

