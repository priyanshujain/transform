import type { ReactNode } from "react";

interface ActionBarProps {
  summary: ReactNode;
  progress?: { done: number; total: number } | null;
  children: ReactNode;
}

export function ActionBar({ summary, progress, children }: ActionBarProps) {
  const pct = progress && progress.total > 0 ? (progress.done / progress.total) * 100 : 0;
  return (
    <div className="action-bar">
      {progress ? (
        <div className="action-progress">
          <span className="spinner" />
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${pct}%` }} />
          </div>
          <span className="progress-label">
            Processing {progress.done} of {progress.total}
          </span>
        </div>
      ) : (
        <span className="bar-summary">{summary}</span>
      )}
      <div className="bar-actions">{children}</div>
    </div>
  );
}
