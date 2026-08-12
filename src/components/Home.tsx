import type { CSSProperties } from "react";
import { useNav } from "../store/useNav";
import { CATEGORIES, TOOLS } from "../tools";
import { Icon } from "./Icon";

export function Home() {
  const go = useNav((s) => s.go);

  return (
    <div className="home">
      <div className="home-head">
        <h1 className="home-title">Pick a tool</h1>
        <p className="home-sub">Photo, PDF and spreadsheet utilities that run entirely on your Mac.</p>
      </div>

      {CATEGORIES.map((cat) => {
        const tools = TOOLS.filter((t) => t.category === cat.id);
        return (
          <section key={cat.id} className="home-section">
            <h2 className="section-label">{cat.label}</h2>
            <div className="tool-grid">
              {tools.map((t) => (
                <button
                  key={t.id}
                  className="tool-card"
                  style={{ "--accent": t.accent } as CSSProperties}
                  onClick={() => go(t.id)}
                >
                  <span className="tool-badge">
                    <Icon d={t.icon} size={20} />
                  </span>
                  <span className="tool-card-text">
                    <span className="tool-name">{t.title}</span>
                    <span className="tool-tag">{t.tagline}</span>
                  </span>
                </button>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
