import { useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { useNav } from "../store/useNav";
import { useTheme } from "../store/useTheme";
import { isDesktop } from "../ipc";
import { checkForUpdates } from "../updater";
import { Icon } from "./Icon";
import { Logo } from "./Logo";
import { Button } from "./Button";

export function Settings() {
  const open = useNav((s) => s.settingsOpen);
  const close = useNav((s) => s.closeSettings);
  const theme = useTheme((s) => s.theme);
  const toggle = useTheme((s) => s.toggle);
  const [version, setVersion] = useState("");

  useEffect(() => {
    if (isDesktop) getVersion().then(setVersion).catch(() => {});
  }, []);

  if (!open) return null;

  return (
    <div className="overlay" onClick={close}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>Settings</h2>
          <button className="icon-btn" onClick={close} aria-label="Close">
            <Icon d="M18 6 6 18M6 6l12 12" size={18} />
          </button>
        </div>

        <div className="setting-row">
          <div className="setting-label">
            <span>Appearance</span>
            <span className="setting-hint">Switch between light and dark.</span>
          </div>
          <div className="segmented">
            <button data-on={theme === "light"} onClick={() => theme !== "light" && toggle()}>
              <Icon d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" size={14} />
              Light
            </button>
            <button data-on={theme === "dark"} onClick={() => theme !== "dark" && toggle()}>
              <Icon size={14}>
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
              </Icon>
              Dark
            </button>
          </div>
        </div>

        {isDesktop && (
          <div className="setting-row">
            <div className="setting-label">
              <span>Updates</span>
              <span className="setting-hint">Check for the latest version.</span>
            </div>
            <Button onClick={() => checkForUpdates(false)}>Check for Updates</Button>
          </div>
        )}

        <div className="sheet-about">
          <div className="about-mark">
            <Logo size={40} />
            <div>
              <div className="about-name">Transform</div>
              <div className="about-version">{version ? `Version ${version}` : "Desktop app"}</div>
            </div>
          </div>
          <p className="about-note">
            Everything runs on your Mac. No accounts, no uploads. Your photos and documents never
            leave the device.
          </p>
        </div>
      </div>
    </div>
  );
}
