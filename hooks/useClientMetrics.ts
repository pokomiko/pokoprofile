"use client";

import { useEffect, useState } from "react";

const sampleMs = 1000;
const historySize = 35;

type MemoryApi = Performance & {
  memory?: {
    usedJSHeapSize: number;
    jsHeapSizeLimit: number;
  };
};

type ClientMetrics = {
  cpuLoad: number;
  cpuSource: "longtask" | "delay";
  memoryMB: number | null;
  memoryPercent: number | null;
  cores: number;
  uptime: number;
  cpuHistory: number[];
  memoryHistory: number[];
};

function percent(value: number, total: number) {
  return Math.min(100, Math.round((value / total) * 1000) / 10);
}

function append(history: number[], value: number | null) {
  return value === null ? history : [...history, value].slice(-historySize);
}

export function useClientMetrics(enabled: boolean) {
  const [metrics, setMetrics] = useState<ClientMetrics>({
    cpuLoad: 0,
    cpuSource: "delay",
    memoryMB: null,
    memoryPercent: null,
    cores: 0,
    uptime: 0,
    cpuHistory: [],
    memoryHistory: []
  });

  useEffect(() => {
    if (!enabled) return;

    function start() {
      let lastTick = performance.now();
      let busyMs = 0;
      let observer: PerformanceObserver | undefined;

      function countTasks(entries: PerformanceEntry[]) {
        for (const entry of entries) {
          const taskStart = Math.max(lastTick, entry.startTime);
          busyMs += Math.max(0, entry.startTime + entry.duration - taskStart);
        }
      }

      if (window.PerformanceObserver?.supportedEntryTypes?.includes("longtask")) {
        try {
          observer = new PerformanceObserver((list) => countTasks(list.getEntries()));
          observer.observe({ type: "longtask" });
        } catch {
          observer?.disconnect();
          observer = undefined;
        }
      }

      const cpuSource = observer ? "longtask" : "delay";
      const cores = navigator.hardwareConcurrency || 0;

      function publish(now: number, cpuLoad: number | null) {
        const heap = (performance as MemoryApi).memory;
        const memoryMB = heap ? Math.round(heap.usedJSHeapSize / 1024 ** 2) : null;
        const memoryPercent = heap?.jsHeapSizeLimit
          ? percent(heap.usedJSHeapSize, heap.jsHeapSizeLimit)
          : null;

        setMetrics((previous) => ({
          cpuLoad: cpuLoad ?? 0,
          cpuSource,
          memoryMB,
          memoryPercent,
          cores,
          uptime: Math.floor(now / 1000),
          cpuHistory: append(previous.cpuHistory, cpuLoad),
          memoryHistory: append(previous.memoryHistory, memoryPercent)
        }));
      }

      publish(lastTick, null);
      const timer = window.setInterval(() => {
        const now = performance.now();
        const elapsed = now - lastTick;
        if (elapsed <= 0) return;

        // A long task can delay the timer and its observer callback together.
        if (observer) countTasks(observer.takeRecords());
        const busy = observer ? busyMs : Math.max(0, elapsed - sampleMs);
        publish(now, percent(busy, elapsed));
        lastTick = now;
        busyMs = 0;
      }, sampleMs);

      return () => {
        window.clearInterval(timer);
        observer?.disconnect();
      };
    }

    let stop: (() => void) | undefined;
    function syncVisibility() {
      stop?.();
      stop = document.hidden ? undefined : start();
    }

    syncVisibility();
    document.addEventListener("visibilitychange", syncVisibility);
    return () => {
      document.removeEventListener("visibilitychange", syncVisibility);
      stop?.();
    };
  }, [enabled]);

  return metrics;
}
