import React from "react";
import { twMerge } from "tailwind-merge";

type Intent = "primary" | "ghost" | "stage2" | "stage3" | "stage4";
type Size = "md" | "lg";

type Props = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  intent?: Intent;
  size?: Size;
  asChild?: boolean;
};

const intentClasses: Record<Intent, string> = {
  primary: "bg-slate-900 text-white hover:bg-slate-800 focus-visible:outline-slate-500",
  ghost: "bg-white/5 text-slate-100 hover:bg-white/10",
  stage2: "bg-stage2/80 text-slate-900 hover:bg-stage2",
  stage3: "bg-stage3/80 text-slate-900 hover:bg-stage3",
  stage4: "bg-stage4/80 text-slate-900 hover:bg-stage4",
};

const sizeClasses: Record<Size, string> = {
  md: "text-sm px-4 py-2",
  lg: "text-base px-5 py-3",
};

export const Button: React.FC<Props> = ({
  className,
  intent = "primary",
  size = "md",
  asChild = false,
  disabled,
  children,
  ...rest
}) => {
  const base =
    "inline-flex items-center justify-center rounded-lg font-medium transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2";
  const disabledClasses = disabled ? "opacity-50 cursor-not-allowed pointer-events-none" : "";
  const classes = twMerge(base, intentClasses[intent], sizeClasses[size], disabledClasses, className);

  // When `asChild` is true, render the child element with button styles
  if (asChild && React.isValidElement(children)) {
    const child = children as React.ReactElement<{ className?: string }>;
    return React.cloneElement(child, {
      className: twMerge(classes, child.props.className),
    });
  }

  return (
    <button className={classes} disabled={disabled} {...rest}>
      {children}
    </button>
  );
};


