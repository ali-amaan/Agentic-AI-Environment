import { useState, useRef, useEffect, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";

type HoverCardProps = {
  trigger: ReactNode;
  children: ReactNode;
  align?: "left" | "center" | "right";
  side?: "top" | "bottom";
  sideOffset?: number;
  openDelay?: number;
  closeDelay?: number;
  className?: string;
};

export const HoverCard = ({
  trigger,
  children,
  align = "center",
  side = "bottom",
  sideOffset = 8,
  openDelay = 200,
  closeDelay = 150,
  className = "",
}: HoverCardProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const openTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimeouts = () => {
    if (openTimeoutRef.current) {
      clearTimeout(openTimeoutRef.current);
      openTimeoutRef.current = null;
    }
    if (closeTimeoutRef.current) {
      clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }
  };

  const handleMouseEnter = () => {
    clearTimeouts();
    openTimeoutRef.current = setTimeout(() => {
      setIsOpen(true);
    }, openDelay);
  };

  const handleMouseLeave = () => {
    clearTimeouts();
    closeTimeoutRef.current = setTimeout(() => {
      setIsOpen(false);
    }, closeDelay);
  };

  useEffect(() => {
    return () => clearTimeouts();
  }, []);

  const alignmentClasses = {
    left: "left-0",
    center: "left-1/2 -translate-x-1/2",
    right: "right-0",
  };

  const sideClasses = {
    top: "bottom-full mb-2",
    bottom: "top-full mt-2",
  };

  const originClasses = {
    top: "origin-bottom",
    bottom: "origin-top",
  };

  return (
    <div
      className="relative inline-block"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <div ref={triggerRef}>{trigger}</div>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            ref={contentRef}
            initial={{ opacity: 0, scale: 0.95, y: side === "bottom" ? -4 : 4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: side === "bottom" ? -4 : 4 }}
            transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
            className={`absolute z-[200] ${alignmentClasses[align]} ${sideClasses[side]} ${originClasses[side]} ${className}`}
            style={{ marginTop: side === "bottom" ? sideOffset : undefined, marginBottom: side === "top" ? sideOffset : undefined }}
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

// Pre-styled card for telemetry hovers
type TelemetryHoverCardProps = {
  title: string;
  children: ReactNode;
  onOpenDetails?: () => void;
};

export const TelemetryHoverContent = ({
  title,
  children,
  onOpenDetails,
}: TelemetryHoverCardProps) => (
  <div className="w-64 bg-slate-900/95 backdrop-blur-xl border border-white/10 rounded-xl shadow-2xl overflow-hidden">
    {/* Header */}
    <div className="px-3 py-2 border-b border-white/5">
      <h4 className="text-xs font-semibold text-white uppercase tracking-wide">{title}</h4>
    </div>
    
    {/* Content */}
    <div className="p-3 space-y-2 text-xs">
      {children}
    </div>

    {/* Footer with action */}
    {onOpenDetails && (
      <div className="px-3 py-2 border-t border-white/5 bg-white/[0.02]">
        <button
          onClick={onOpenDetails}
          className="w-full text-xs text-slate-400 hover:text-emerald-400 transition-colors text-center py-1 rounded hover:bg-white/5"
        >
          Open details →
        </button>
      </div>
    )}
  </div>
);

// Stat row for hover cards
export const HoverStatRow = ({
  label,
  value,
  valueColor,
}: {
  label: string;
  value: string | number;
  valueColor?: string;
}) => (
  <div className="flex items-center justify-between">
    <span className="text-slate-400">{label}</span>
    <span className={`font-medium ${valueColor || "text-white"}`}>{value}</span>
  </div>
);

