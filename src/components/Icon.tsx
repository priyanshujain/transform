import type { ReactNode } from "react";

interface IconProps {
  d?: string;
  size?: number;
  strokeWidth?: number;
  children?: ReactNode;
}

export function Icon({ d, size = 16, strokeWidth = 1.6, children }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children ?? <path d={d} />}
    </svg>
  );
}
