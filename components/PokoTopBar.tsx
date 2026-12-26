"use client";

import { useEffect, useRef, useState } from "react";
import {
  Activity, AppWindow, CalendarDays, Images, LayoutPanelLeft, Monitor, Rocket,
  Leaf, Moon, PanelsTopLeft, SquareTerminal, Sun, Wifi, WifiOff
} from "lucide-react";
import type { DataSaver } from "@/hooks/useDataSaver";
import { dataModes } from "@/lib/dataSaver";
import type { AppId, AppState, Theme } from "@/lib/types";
import { cx } from "@/lib/cx";

type PokoTopBarProps = {
  data: DataSaver;
  activeApp?: AppId;
  apps: Record<AppId, AppState>;
  theme: Theme;
  showDesktop: boolean;
  onLaunch: (id: AppId) => void;
  onArrange: () => void;
  onToggleTheme: () => void;
  onToggleDesktop: () => void;
};

const launchers = [
  { id: "terminal", label: "Terminal", Icon: SquareTerminal },
  { id: "gallery", label: "Gallery", Icon: Images },
  { id: "monitor", label: "System Monitor", Icon: Activity },
  { id: "lab", label: "DevOps Lab", Icon: Rocket }
] as const;

const links = [
  { label: "Facebook", href: "https://www.facebook.com/pokomiko", logo: <span className="facebook">f</span> },
  { label: "X", href: "https://x.com/Poko_miko", logo: <span className="x-logo">&#x1D54F;</span> },
  { label: "VRChat", href: "https://vrchat.com/home/user/usr_21c3ad19-5da2-4f9b-b373-0d0d8af38c7a",
    logo: <span className="vrchat-logo" /> }
];

function SocialLinks() {
  return (
    <nav className="social-links" aria-label="Social links">
      {links.map(({ href, label, logo }) => (
        <a key={label} href={href} target="_blank" rel="noopener noreferrer" title={label} aria-label={label}>
          {logo}
        </a>
      ))}
    </nav>
  );
}

function Clock() {
  const [now, setNow] = useState<Date>();

  useEffect(() => {
    let timer: number;
    function tick() {
      window.clearTimeout(timer);
      if (document.hidden) return;
      setNow(new Date());
      timer = window.setTimeout(tick, 60000 - Date.now() % 60000);
    }
    tick();
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);

  return (
    <time className="clock" dateTime={now?.toISOString()} title={now?.toDateString()}>
      <CalendarDays />
      <span>{now?.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}</span>
      <b>{now?.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</b>
    </time>
  );
}

function NetworkStatus() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  return (
    <span className="network" title={online ? "Online" : "Offline"}>
      {online ? <Wifi aria-label="Online" /> : <WifiOff aria-label="Offline" />}
    </span>
  );
}

export function PokoTopBar({
  activeApp, apps, theme, showDesktop, onLaunch, onToggleTheme, onArrange, onToggleDesktop, data
}: PokoTopBarProps) {
  const menu = useRef<HTMLDetailsElement>(null);
  const themeLabel = theme === "dark" ? "Switch to light mode" : "Switch to dark mode";
  const desktopLabel = showDesktop ? "Restore windows" : "Show desktop";
  const DesktopIcon = showDesktop ? AppWindow : Monitor;

  useEffect(() => {
    function dismiss(event: Event) {
      if (menu.current && !menu.current.contains(event.target as Node)) menu.current.open = false;
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape" && menu.current?.open) {
        menu.current.open = false;
        menu.current.querySelector("summary")?.focus();
      }
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, []);

  return (
    <header className="topbar">
      <details ref={menu} className="system-menu">
        <summary aria-label="PokoOS menu" title="PokoOS menu">
          <img src="/images/poko-mark.webp" alt="Poko" width={66} height={35} />
          {data.mode && data.saving && <Leaf className="saver-mark" size={14} aria-label="Data Saver active" />}
        </summary>
        <div className="system-options" onClick={() => { if (menu.current) menu.current.open = false; }}>
          <strong><PanelsTopLeft size={17} /> PokoOS</strong>
          <fieldset className="data-saver" onClick={(event) => event.stopPropagation()}>
            <legend><Leaf size={15} />Data Saver</legend>
            <div>
              {dataModes.map((mode) => (
                <label key={mode}>
                  <input type="radio" name="data-mode" value={mode} checked={mode === data.mode}
                    onChange={() => data.select(mode)} />
                  {mode}
                </label>
              ))}
            </div>
            <span role="status">{data.saving ? "Lite wallpaper · Preview photos" : "Standard quality"}</span>
          </fieldset>
          <hr />
          {launchers.map(({ id, label, Icon }) => (
            <button key={id} onClick={() => onLaunch(id)}><Icon size={16} /> {label}</button>
          ))}
          <hr />
          <button onClick={onToggleDesktop}><DesktopIcon size={16} /> {desktopLabel}</button>
          <button onClick={onArrange}><LayoutPanelLeft size={16} /> Reset window layout</button>
          <SocialLinks />
        </div>
      </details>
      <nav className="app-dock" aria-label="PokoOS apps">
        {launchers.map(({ id, label, Icon }) => (
          <button
            key={id}
            className={cx("dock-icon", id, activeApp === id && "active", apps[id] !== "closed" && "running")}
            title={label}
            aria-label={`Open ${label}`}
            aria-pressed={activeApp === id}
            onClick={() => onLaunch(id)}
          >
            <Icon strokeWidth={2.2} />
          </button>
        ))}
      </nav>
      <Clock />
      <div className="topbar-right">
        <SocialLinks />
        <NetworkStatus />
        <button className="icon-button" title={themeLabel} aria-label={themeLabel} onClick={onToggleTheme}>
          {theme === "dark" ? <Sun /> : <Moon />}
        </button>
        <button className="icon-button desktop-toggle" title={desktopLabel} aria-label={desktopLabel} onClick={onToggleDesktop}>
          <DesktopIcon />
        </button>
      </div>
    </header>
  );
}
