"use client";

import { useEffect, useState } from "react";

const sampleMs = 1000;
const historySize = 35;
const deliveryToleranceMs = 1.5;
const minProbes = 5;

type MemoryApi = Performance & {
  memory?: {
    usedJSHeapSize: number;
    jsHeapSizeLimit: number;
  };
};

type ClientMetrics = {
  cpuLoad: number | null;
  cpuSource: "probe" | "longtask" | "delay";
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

export function useClientMetrics(enabled: boolean, measureUsage: boolean) {
  const [metrics, setMetrics] = useState<ClientMetrics>({
    cpuLoad: null,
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
      if (!measureUsage) {
        const tick = () => setMetrics((previous) => ({
          ...previous, uptime: Math.floor(performance.now() / 1000)
        }));
        tick();
        const timer = window.setInterval(tick, sampleMs);
        return () => window.clearInterval(timer);
      }

      let lastTick = performance.now();
      let busyMs = 0;
      let probes = 0;
      let delayed = 0;
      let worker: Worker | undefined;
      let observer: PerformanceObserver | undefined;

      // Estimate the fraction of time the page cannot promptly service a message.
      // Ignore ordinary cross-thread delivery time and samples from previous ticks.
      try {
        worker = new Worker("/monitor-probe.js");
        worker.onmessage = (event: MessageEvent<number>) => {
          const sentAt = event.data - performance.timeOrigin;
          if (sentAt < lastTick) return;
          probes++;
          if (performance.now() - sentAt > deliveryToleranceMs) delayed++;
        };
        worker.onerror = () => worker?.terminate();
      } catch {
        // Some browsers or content policies disable workers. Use the fallback below.
      }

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

      const cores = navigator.hardwareConcurrency || 0;

      function publish(now: number, cpuLoad: number | null, cpuSource: ClientMetrics["cpuSource"]) {
        const heap = (performance as MemoryApi).memory;
        const memoryMB = heap ? Math.round(heap.usedJSHeapSize / 1024 ** 2) : null;
        const memoryPercent = heap?.jsHeapSizeLimit
          ? percent(heap.usedJSHeapSize, heap.jsHeapSizeLimit)
          : null;

        setMetrics((previous) => ({
          cpuLoad,
          cpuSource,
          memoryMB,
          memoryPercent,
          cores,
          uptime: Math.floor(now / 1000),
          cpuHistory: append(previous.cpuHistory, cpuLoad),
          memoryHistory: append(previous.memoryHistory, memoryPercent)
        }));
      }

      publish(lastTick, null, "probe");
      const timer = window.setInterval(() => {
        const now = performance.now();
        const elapsed = now - lastTick;
        if (elapsed <= 0) return;

        // A long task can delay the timer and its observer callback together.
        if (observer) countTasks(observer.takeRecords());
        if (probes >= minProbes) {
          publish(now, percent(delayed, probes), "probe");
        } else if (observer) {
          publish(now, percent(busyMs, elapsed), "longtask");
        } else {
          publish(now, percent(Math.max(0, elapsed - sampleMs), elapsed), "delay");
        }
        lastTick = now;
        busyMs = 0;
        probes = 0;
        delayed = 0;
      }, sampleMs);

      return () => {
        window.clearInterval(timer);
        worker?.terminate();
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
  }, [enabled, measureUsage]);

  return metrics;
}
