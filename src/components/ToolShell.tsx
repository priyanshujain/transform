import type { ReactNode } from "react";
import { toolById, type ToolId } from "../tools";

interface ToolShellProps {
  id: ToolId;
  lede?: string;
  children: ReactNode;
}

export function ToolShell({ id, lede, children }: ToolShellProps) {
  const tool = toolById(id);
  return (
    <div className="tool">
      <div className="tool-head">
        <h1 className="tool-title">{tool.title}</h1>
        <p className="tool-hint">{lede ?? tool.tagline}</p>
      </div>
      {children}
    </div>
  );
}
