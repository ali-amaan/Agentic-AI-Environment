import React from "react";
import { twMerge } from "tailwind-merge";

type Props = React.HTMLAttributes<HTMLDivElement>;

export const Card: React.FC<Props> = ({ className, children, ...rest }) => (
  <div
    className={twMerge(
      "rounded-2xl border border-white/10 bg-white/5 backdrop-blur-sm shadow-lg shadow-black/30",
      className,
    )}
    {...rest}
  >
    {children}
  </div>
);


