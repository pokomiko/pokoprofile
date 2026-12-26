"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { useDevOpsLab } from "@/hooks/useDevOpsLab";
import { useDataSaver } from "@/hooks/useDataSaver";
import { BootScreen } from "@/components/BootScreen";
import { GalleryApp } from "@/components/GalleryApp";
import { MonitorApp } from "@/components/MonitorApp";
import { PokoTopBar } from "@/components/PokoTopBar";
import { PortfolioTerminal } from "@/components/PortfolioTerminal";
import { compactQuery, type AppId, type AppState, type AppWindowProps, type Theme } from "@/lib/types";

const DevOpsLab = dynamic(() => import("@/components/DevOpsLab").then((module) => module.DevOpsLab));

const defaultStack: AppId[] = ["monitor", "gallery", "terminal"];
const initialApps: Record<AppId, AppState> = {
  terminal: "open", gallery: "open", monitor: "open", lab: "closed"
};

function subscribeLayout(notify: () => void) {
  const media = window.matchMedia(compactQuery);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}

export function PokoDesktop() {
  const labSession = useDevOpsLab();
  const data = useDataSaver();
  const [booting, setBooting] = useState(true);
  const finishBoot = useCallback(() => setBooting(false), []);
  const [theme, setTheme] = useState<Theme>("light");
  const [apps, setApps] = useState(initialApps);
  const [stack, setStack] = useState(defaultStack);
  const [maximized, setMaximized] = useState<Partial<Record<AppId, boolean>>>({});
  const [layoutVersion, setLayoutVersion] = useState(0);
  const [showDesktop, setShowDesktop] = useState(false);
  // Avoid a speculative gallery request before the browser reports its layout.
  const compact = useSyncExternalStore(subscribeLayout, () => window.matchMedia(compactQuery).matches, () => true);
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
    setMaximized({});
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

  function covered(id: AppId) {
    return booting || stack.slice(stack.indexOf(id) + 1).some((other) => apps[other] === "open" && maximized[other]);
  }

  const session = {
    terminal: displayState("terminal"),
    gallery: displayState("gallery"),
    monitor: displayState("monitor"),
    lab: displayState("lab")
  };

  function windowProps(id: AppId): AppWindowProps {
    return {
      state: session[id],
      zIndex: 10 + stack.indexOf(id),
      active: !booting && active === id,
      maximized: maximized[id] ?? false,
      layoutVersion,
      onFocus: () => focusApp(id),
      onMaximize: (value) => setMaximized((current) => ({ ...current, [id]: value })),
      onHide: (state) => setApps((current) => ({ ...current, [id]: state }))
    };
  }

  return (
    <main className="poko-os" data-theme={theme}>
      {data.mode && <picture key={data.saving ? "lite" : "normal"}>
        {data.saving ? <source type="image/avif" srcSet="/images/wallpaper-lite.avif" /> : <>
          <source type="image/avif" media="(max-width: 960px), (max-width: 1600px) and (max-height: 900px)" srcSet="/images/wallpaper-small.avif" />
          <source type="image/avif" srcSet="/images/wallpaper-wide.avif" />
        </>}
        <source media="(max-width: 960px), (max-width: 1600px) and (max-height: 900px)" srcSet="/images/wallpaper-small.webp" />
        <img
          className="wallpaper"
          src={data.saving ? "/images/wallpaper-small.webp" : "/images/vrchat/vrchat-24.webp"}
          alt=""
          fetchPriority="high"
          draggable={false}
        />
      </picture>}
      <img className="desktop-logo" src="/images/poko-mark.webp" alt="Poko" draggable={false} />
      <div inert={booting}>
        <PokoTopBar
          data={data}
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
          labSession={labSession}
        />
        <GalleryApp {...windowProps("gallery")} paused={covered("gallery")} saving={data.saving} />
        <MonitorApp {...windowProps("monitor")} apps={session} onLaunch={launchApp} paused={covered("monitor")} />
        {stack.includes("lab") && <DevOpsLab {...windowProps("lab")} {...labSession} />}
      </div>
      {booting && <BootScreen onComplete={finishBoot} />}
    </main>
  );
}
