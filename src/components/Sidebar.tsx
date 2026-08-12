import type { CSSProperties } from "react";
import { useNav } from "../store/useNav";
import { useTheme } from "../store/useTheme";
import { CATEGORIES, TOOLS } from "../tools";
import { Icon } from "./Icon";
import { Logo } from "./Logo";

export function Sidebar() {
  const view = useNav((s) => s.view);
  const go = useNav((s) => s.go);
  const home = useNav((s) => s.home);
  const openSettings = useNav((s) => s.openSettings);
  const theme = useTheme((s) => s.theme);
  const toggle = useTheme((s) => s.toggle);

  return (
    <aside className="sidebar">
      <div className="sidebar-head" data-tauri-drag-region>
        <button className="brand" onClick={home} aria-label="Home">
          <Logo size={22} />
          <span className="brand-name">Transform</span>
        </button>
      </div>

      <nav className="sidebar-nav">
        {CATEGORIES.map((cat) => (
          <div className="nav-group" key={cat.id}>
            <div className="nav-group-label">{cat.label}</div>
            {TOOLS.filter((t) => t.category === cat.id).map((t) => (
              <button
                key={t.id}
                className="nav-item"
                data-active={view === t.id}
                onClick={() => go(t.id)}
                style={{ "--accent": t.accent } as CSSProperties}
              >
                <span className="nav-icon">
                  <Icon d={t.icon} size={17} />
                </span>
                <span className="nav-label">{t.title}</span>
              </button>
            ))}
          </div>
        ))}
      </nav>

      <div className="sidebar-foot">
        <button
          className="icon-btn"
          onClick={toggle}
          aria-label="Toggle theme"
          title={theme === "dark" ? "Light theme" : "Dark theme"}
        >
          {theme === "dark" ? (
            <Icon size={17}>
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
            </Icon>
          ) : (
            <Icon d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" size={17} />
          )}
        </button>
        <button className="icon-btn" onClick={openSettings} aria-label="Settings">
          <Icon d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" size={17} />
        </button>
      </div>
    </aside>
  );
}
