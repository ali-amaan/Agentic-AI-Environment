import { motion, AnimatePresence } from "motion/react";

type Props = {
  tasks: string[];
  onSelect: (task: string) => void;
  loading?: boolean;
};

export const SuggestedTasks = ({ tasks, onSelect, loading }: Props) => {
  if (!tasks.length && !loading) return null;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-[10px] text-slate-500 uppercase tracking-wider mr-1 flex items-center gap-1.5">
        {loading ? (
          <>
            <motion.span
              className="w-1 h-1 rounded-full bg-slate-500"
              animate={{ opacity: [0.3, 1, 0.3] }}
              transition={{ duration: 0.8, repeat: Infinity, delay: 0 }}
            />
            <motion.span
              className="w-1 h-1 rounded-full bg-slate-500"
              animate={{ opacity: [0.3, 1, 0.3] }}
              transition={{ duration: 0.8, repeat: Infinity, delay: 0.15 }}
            />
            <motion.span
              className="w-1 h-1 rounded-full bg-slate-500"
              animate={{ opacity: [0.3, 1, 0.3] }}
              transition={{ duration: 0.8, repeat: Infinity, delay: 0.3 }}
            />
          </>
        ) : (
          "Suggestions:"
        )}
      </span>
      <AnimatePresence mode="popLayout">
        {tasks.map((task, idx) => (
          <motion.button
            key={task}
            initial={{ opacity: 0, scale: 0.8, y: 5 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.8 }}
            transition={{
              duration: 0.15,
              delay: idx * 0.03,
              ease: [0.23, 1, 0.32, 1],
            }}
            layout
            className="text-[11px] rounded-lg border border-slate-700/50 bg-slate-800/50 px-2.5 py-1 text-slate-300 hover:bg-slate-700/50 hover:border-slate-600/50 hover:text-slate-100 transition-colors"
            onClick={() => onSelect(task)}
            type="button"
          >
            {task}
          </motion.button>
        ))}
      </AnimatePresence>
    </div>
  );
};
