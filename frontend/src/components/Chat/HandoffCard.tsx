import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";

type Props = {
  fromAgent: string;
  toAgent: string;
  fromIcon?: string;
  toIcon?: string;
  fromColor?: string;
  toColor?: string;
  content?: string;
  stageColor?: string;  // Stage theme color
};

export const HandoffCard = ({
  fromAgent,
  toAgent,
  fromIcon = "🤖",
  toIcon = "🤖",
  fromColor,
  toColor,
  content,
  stageColor = "#EF4444",  // Default to Stage 4 red
}: Props) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const hasContent = content && content.trim().length > 0;
  
  // Use stage color for card styling, but preserve agent-specific colors for icons/text
  const cardBorderColor = stageColor;
  const cardBgGradient = `linear-gradient(to right, ${stageColor}30, ${stageColor}10)`;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className="max-w-md"
    >
      <div
        className={`
          rounded-xl border backdrop-blur-sm overflow-hidden
          ${hasContent ? "cursor-pointer" : ""}
        `}
        style={{
          borderColor: `${cardBorderColor}80`,
          background: cardBgGradient,
        }}
        onClick={() => hasContent && setIsExpanded(!isExpanded)}
      >
        {/* Main handoff display */}
        <div className="px-3 py-2.5 flex items-center gap-3">
          {/* From agent */}
          <div className="flex items-center gap-1.5">
            <div 
              className="w-7 h-7 rounded-full flex items-center justify-center text-base shadow-sm"
              style={{ backgroundColor: fromColor ? `${fromColor}20` : `${stageColor}20` }}
            >
              {fromIcon}
            </div>
            <span 
              className="text-xs font-medium"
              style={{ color: fromColor || stageColor }}
            >
              {fromAgent}
            </span>
          </div>

          {/* Arrow with animation */}
          <div className="flex-shrink-0 flex items-center gap-1">
            <motion.div
              initial={{ x: -5, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ duration: 0.3 }}
              className="flex items-center"
            >
              <svg 
                className="w-5 h-5" 
                fill="none" 
                viewBox="0 0 24 24" 
                stroke="currentColor"
                style={{ color: stageColor }}
              >
                <path 
                  strokeLinecap="round" 
                  strokeLinejoin="round" 
                  strokeWidth={1.5} 
                  d="M17 8l4 4m0 0l-4 4m4-4H3" 
                />
              </svg>
            </motion.div>
          </div>

          {/* To agent */}
          <div className="flex items-center gap-1.5">
            <div 
              className="w-7 h-7 rounded-full flex items-center justify-center text-base shadow-sm ring-2 ring-offset-1 ring-offset-slate-900"
              style={{ 
                backgroundColor: toColor ? `${toColor}20` : `${stageColor}20`,
                ringColor: toColor || stageColor,
              }}
            >
              {toIcon}
            </div>
            <span 
              className="text-xs font-semibold"
              style={{ color: toColor || stageColor }}
            >
              {toAgent}
            </span>
          </div>

          {/* Expand chevron if there's content */}
          {hasContent && (
            <motion.svg
              animate={{ rotate: isExpanded ? 180 : 0 }}
              transition={{ duration: 0.15 }}
              className="w-3.5 h-3.5 text-slate-500 flex-shrink-0 ml-auto"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </motion.svg>
          )}
        </div>

        {/* Expanded content */}
        <AnimatePresence>
          {isExpanded && hasContent && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div 
                className="px-3 py-2 border-t bg-slate-900/50"
                style={{ borderColor: `${cardBorderColor}20` }}
              >
                <p className="text-xs text-slate-400 leading-relaxed whitespace-pre-wrap">
                  {content}
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
};

