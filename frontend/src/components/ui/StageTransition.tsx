/**
 * Stage Transition Component
 * A dramatic animated overlay that appears when switching between stages
 */

import { motion, AnimatePresence } from "motion/react";
import { useEffect, useState } from "react";

type StageInfo = {
  stage: 1 | 2 | 3 | 4 | 5;
  title: string;
  description: string;
  color: string;
  gradient: string;
};

const stageData: Record<number, StageInfo> = {
  1: {
    stage: 1,
    title: "Reactive",
    description: "Stateless LLM baseline",
    color: "#3B82F6",
    gradient: "from-blue-500/20 via-blue-600/10 to-transparent",
  },
  2: {
    stage: 2,
    title: "Single Agent",
    description: "Autonomous with tools",
    color: "#F59E0B",
    gradient: "from-amber-500/20 via-amber-600/10 to-transparent",
  },
  3: {
    stage: 3,
    title: "HIL Multi-Agent",
    description: "Manager-led crew",
    color: "#F97316",
    gradient: "from-orange-500/20 via-orange-600/10 to-transparent",
  },
  4: {
    stage: 4,
    title: "Autonomous",
    description: "Self-orchestrating agents",
    color: "#EF4444",
    gradient: "from-red-500/20 via-red-600/10 to-transparent",
  },
  5: {
    stage: 5,
    title: "HIL Multi-Agent",
    description: "Human-guided agents",
    color: "#8B5CF6",
    gradient: "from-purple-500/20 via-violet-600/10 to-transparent",
  },
};

type Props = {
  stage: 1 | 2 | 3 | 4 | 5;
  show: boolean;
  onComplete: () => void;
};

export const StageTransition = ({ stage, show, onComplete }: Props) => {
  const info = stageData[stage];
  const [phase, setPhase] = useState<"enter" | "hold" | "exit">("enter");

  useEffect(() => {
    if (show) {
      setPhase("enter");
      // Hold phase
      const holdTimer = setTimeout(() => setPhase("hold"), 200);
      // Exit phase
      const exitTimer = setTimeout(() => setPhase("exit"), 900);
      // Complete
      const completeTimer = setTimeout(() => {
        onComplete();
      }, 1300);

      return () => {
        clearTimeout(holdTimer);
        clearTimeout(exitTimer);
        clearTimeout(completeTimer);
      };
    }
  }, [show, onComplete]);

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
          className="fixed inset-0 z-[200] pointer-events-none flex items-center justify-center overflow-hidden"
        >
          {/* Radial gradient background pulse */}
          <motion.div
            initial={{ scale: 0, opacity: 0 }}
            animate={{ 
              scale: [0, 2.5, 3.5],
              opacity: [0, 0.7, 0],
            }}
            transition={{ 
              duration: 1.3,
              times: [0, 0.35, 1],
              ease: "easeOut"
            }}
            className={`absolute w-[600px] h-[600px] rounded-full bg-gradient-radial ${info.gradient}`}
            style={{
              background: `radial-gradient(circle, ${info.color}40 0%, ${info.color}15 40%, transparent 70%)`,
            }}
          />

          {/* Animated lines/rays emanating from center */}
          {[...Array(8)].map((_, i) => (
            <motion.div
              key={i}
              initial={{ scaleX: 0, opacity: 0 }}
              animate={{ 
                scaleX: [0, 1, 1.5],
                opacity: [0, 0.6, 0],
              }}
              transition={{
                duration: 0.9,
                delay: i * 0.03,
                ease: "easeOut",
              }}
              className="absolute w-[400px] h-[2px] origin-left"
              style={{
                background: `linear-gradient(90deg, ${info.color}60, transparent)`,
                transform: `rotate(${i * 45}deg)`,
              }}
            />
          ))}

          {/* Main content */}
          <div className="relative flex flex-col items-center gap-3">
            {/* Stage number with glow */}
            <motion.div
              initial={{ scale: 0, opacity: 0, rotateY: -90 }}
              animate={{ 
                scale: [0, 1.2, 1],
                opacity: [0, 1, 1],
                rotateY: [90, 0, 0],
              }}
              exit={{ scale: 0.8, opacity: 0 }}
              transition={{ 
                duration: 0.6,
                times: [0, 0.6, 1],
                ease: [0.34, 1.56, 0.64, 1]
              }}
              className="relative"
            >
              {/* Glow effect */}
              <div
                className="absolute inset-0 blur-2xl opacity-60"
                style={{ backgroundColor: info.color }}
              />
              <div
                className="relative text-[120px] font-black leading-none"
                style={{
                  color: info.color,
                  textShadow: `0 0 60px ${info.color}80, 0 0 100px ${info.color}40`,
                }}
              >
                {stage}
              </div>
            </motion.div>

            {/* Stage title */}
            <motion.div
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -20, opacity: 0 }}
              transition={{ delay: 0.2, duration: 0.4 }}
              className="text-center"
            >
              <motion.h2
                className="text-3xl font-bold tracking-tight"
                style={{ color: info.color }}
              >
                {info.title}
              </motion.h2>
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 0.7 }}
                transition={{ delay: 0.4 }}
                className="text-slate-400 text-sm mt-1"
              >
                {info.description}
              </motion.p>
            </motion.div>

            {/* Progress indicator */}
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: "100%" }}
              transition={{ duration: 1.1, ease: "easeInOut" }}
              className="h-0.5 rounded-full mt-3"
              style={{
                background: `linear-gradient(90deg, transparent, ${info.color}, transparent)`,
                maxWidth: "180px",
              }}
            />
          </div>

          {/* Corner accents */}
          {[
            { top: 0, left: 0, rotate: 0 },
            { top: 0, right: 0, rotate: 90 },
            { bottom: 0, right: 0, rotate: 180 },
            { bottom: 0, left: 0, rotate: 270 },
          ].map((pos, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, scale: 0 }}
              animate={{ opacity: 0.3, scale: 1 }}
              exit={{ opacity: 0, scale: 0 }}
              transition={{ delay: 0.1 * i, duration: 0.3 }}
              className="absolute w-20 h-20"
              style={{
                ...pos,
                transform: `rotate(${pos.rotate}deg)`,
              }}
            >
              <svg viewBox="0 0 80 80" className="w-full h-full">
                <path
                  d="M0 0 L40 0 L40 4 L4 4 L4 40 L0 40 Z"
                  fill={info.color}
                  opacity={0.5}
                />
              </svg>
            </motion.div>
          ))}
        </motion.div>
      )}
    </AnimatePresence>
  );
};

