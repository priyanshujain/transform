import { useNav } from "../store/useNav";
import { toolById } from "../tools";

export function Topbar() {
  const view = useNav((s) => s.view);
  const tool = view === "home" ? null : toolById(view);

  return (
    <div className="topbar" data-tauri-drag-region>
      {tool && (
        <span className="topbar-title">
          <span className="topbar-dot" style={{ background: tool.accent }} />
          {tool.title}
        </span>
      )}
    </div>
  );
}
