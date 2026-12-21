"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { BootScreen } from "@/components/BootScreen";
import { GalleryApp } from "@/components/GalleryApp";
import { MonitorApp } from "@/components/MonitorApp";
import { PokoTopBar } from "@/components/PokoTopBar";
import { PortfolioTerminal } from "@/components/PortfolioTerminal";
import { compactQuery, type AppId, type AppState, type AppWindowProps, type Theme } from "@/lib/types";

const defaultStack: AppId[] = ["monitor", "gallery", "terminal"];
const initialApps: Record<AppId, AppState> = { terminal: "open", gallery: "open", monitor: "open" };

function subscribeLayout(notify: () => void) {
  const media = window.matchMedia(compactQuery);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}

export function PokoDesktop() {
  const [booting, setBooting] = useState(true);
  const finishBoot = useCallback(() => setBooting(false), []);
  const [theme, setTheme] = useState<Theme>("light");
  const [apps, setApps] = useState(initialApps);
  const [stack, setStack] = useState(defaultStack);
  const [layoutVersion, setLayoutVersion] = useState(0);
  const [showDesktop, setShowDesktop] = useState(false);
  const compact = useSyncExternalStore(subscribeLayout, () => window.matchMedia(compactQuery).matches, () => false);
  const active = showDesktop ? undefined : stack.findLast((id) => apps[id] === "open");

  const focusApp = useCallback((app: AppId) => {
    setStack((current) => current.at(-1) === app ? current : [...current.filter((id) => id !== app), app]);
  }, []);

  const launchApp = useCallback((app: AppId) => {
    setShowDesktop(false);
    setApps((current) => current[app] === "open" ? current : { ...current, [app]: "open" });
    focusApp(app);
  }, [focusApp]);

  function arrangeWindows() {
    setShowDesktop(false);
    setApps(initialApps);
    setStack(defaultStack);
    setLayoutVersion((current) => current + 1);
  }

  useEffect(() => {
    try {
      if (localStorage.getItem("poko-theme") === "dark") setTheme("dark");
    } catch { /* Storage may be disabled. */ }

    function handleTheme(event: Event) {
      const mode = (event as CustomEvent<{ mode: Theme }>).detail?.mode;
      if (mode === "light" || mode === "dark") changeTheme(mode);
    }

    window.addEventListener("poko:set-theme", handleTheme);
    return () => window.removeEventListener("poko:set-theme", handleTheme);
  }, []);

  function changeTheme(mode: Theme) {
    setTheme(mode);
    try {
      localStorage.setItem("poko-theme", mode);
    } catch { /* The current session can still change theme. */ }
  }

  function displayState(id: AppId) {
    return (showDesktop || (compact && active !== id)) && apps[id] === "open" ? "minimized" : apps[id];
  }

  const session = {
    terminal: displayState("terminal"),
    gallery: displayState("gallery"),
    monitor: displayState("monitor")
  };

  function windowProps(id: AppId): AppWindowProps {
    return {
      state: session[id],
      zIndex: 10 + stack.indexOf(id),
      active: !booting && active === id,
      layoutVersion,
      onFocus: () => focusApp(id),
      onHide: (state) => setApps((current) => ({ ...current, [id]: state }))
    };
  }

  return (
    <main className="poko-os" data-theme={theme}>
      <img
        className="wallpaper"
        src="/images/vrchat/vrchat-24.webp"
        alt=""
        fetchPriority="high"
        draggable={false}
      />
      <img className="desktop-logo" src="/images/poko-mark.webp" alt="Poko" draggable={false} />
      <div inert={booting}>
        <PokoTopBar
          activeApp={active}
          apps={apps}
          theme={theme}
          showDesktop={showDesktop}
          onLaunch={launchApp}
          onArrange={arrangeWindows}
          onToggleDesktop={() => setShowDesktop(!showDesktop)}
          onToggleTheme={() => changeTheme(theme === "dark" ? "light" : "dark")}
        />
        <PortfolioTerminal
          {...windowProps("terminal")}
          onLaunch={launchApp}
          apps={session}
        />
        <GalleryApp {...windowProps("gallery")} />
        <MonitorApp {...windowProps("monitor")} apps={session} onLaunch={launchApp} />
      </div>
      {booting && <BootScreen onComplete={finishBoot} />}
    </main>
  );
}
