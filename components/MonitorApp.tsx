"use client";

import { useState } from "react";
import { Activity, Clock3, Cpu, Gauge, List, MemoryStick, Rows2 } from "lucide-react";
import { PokoWindow } from "@/components/PokoWindow";
import { useClientMetrics } from "@/hooks/useClientMetrics";
import { pageTiming } from "@/lib/pageTiming";
import { processes, type AppId, type AppState, type AppWindowProps } from "@/lib/types";

const cpuLabels = {
  probe: { name: "CPU · Page estimate", hint: "Estimated main-thread load from delayed messages, sampled every second" },
  longtask: { name: "CPU · Long tasks", hint: "Page time spent in long main-thread tasks" },
  delay: { name: "CPU · Loop delay", hint: "Page event loop delay estimate" }
};

function Meter({ value, history, chart }: { value: number | null; history: number[]; chart: boolean }) {
  if (value === null) return <span className="unavailable">Unavailable</span>;
  if (!chart) {
    return (
      <div className="meter" aria-hidden="true">
        <span style={{ transform: `scaleX(${value / 100})` }} />
      </div>
    );
  }
  const max = Math.max(1, ...history);
  return (
    <div className="samples" title={`Last ${history.length} samples. Scale 0 to ${max}%`}>
      {history.map((sample, i) => (
        <span key={i} style={{ height: `${sample * 100 / max}%` }} title={`${sample}%`} />
      ))}
    </div>
  );
}

function NavigationTiming() {
  const timings = pageTiming();
  if (!timings.length) return <div className="processes">Navigation timing unavailable</div>;
  const total = Math.max(1, ...timings.map(({ value }) => value));
  return (
    <dl className="page-timing" aria-label="Browser timings since navigation">
      {timings.map(({ name, value, label }) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>
            <span aria-hidden="true"><i style={{ transform: `scaleX(${value / total})` }} /></span>
            {label}
          </dd>
        </div>
      ))}
    </dl>
  );
}

type MonitorProps = AppWindowProps & {
  paused: boolean;
  apps: Record<AppId, AppState>;
  onLaunch: (app: AppId) => void;
};

export function MonitorApp({ apps, onLaunch, paused, ...props }: MonitorProps) {
  const [chart, setChart] = useState(false);
  const [view, setView] = useState<"usage" | "processes" | "timing">("usage");
  const { cpuLoad, cpuSource, cores, uptime, memoryMB, memoryPercent, cpuHistory, memoryHistory } =
    useClientMetrics(!paused && props.state === "open", view === "usage");
  const time = [Math.floor(uptime / 3600), Math.floor(uptime / 60) % 60, uptime % 60]
    .map((n) => String(n).padStart(2, "0")).join(":");
  const modeLabel = view !== "usage" ? "Show usage" : chart ? "Show usage meters" : "Show history";
  const ModeIcon = view === "usage" && !chart ? Activity : Rows2;
  const listLabel = view === "processes" ? "Show usage" : "Show processes";
  const ListIcon = view === "processes" ? Activity : List;
  const timingLabel = view === "timing" ? "Return to usage" : "Show page load timings";

  return (
    <PokoWindow
      key={props.layoutVersion}
      {...props}
      id="monitor"
      title="System Monitor"
      actions={
        <>
          {view !== "processes" && <button title={modeLabel} aria-label={modeLabel}
            onClick={() => view === "usage" ? setChart(!chart) : setView("usage")}>
            <ModeIcon size={17} />
          </button>}
          <button title={listLabel} aria-label={listLabel} onClick={() => setView(view === "processes" ? "usage" : "processes")}>
            <ListIcon size={17} />
          </button>
        </>
      }
    >
      <div className="monitor-app">
        {view === "timing" ? <NavigationTiming /> : view === "processes" ? (
          <div className="processes">
            <div><span>PID</span><span>Process</span><span>State</span></div>
            {processes.filter(({ id }) => apps[id] !== "closed").map(({ id, pid, name }) => (
              <button key={id} title={`Open ${name}`} onClick={() => onLaunch(id)}>
                <span>{pid}</span><span>{name}</span><span>{apps[id]}</span>
              </button>
            ))}
          </div>
        ) : <div className="metrics">
          <div className="metric cpu" title={cpuLabels[cpuSource].hint}>
            <div className="metric-label">
              <Cpu size={17} />{cpuLabels[cpuSource].name}
              <b>{cpuLoad === null ? "..." : `${cpuLoad.toFixed(1)}%`}</b>
            </div>
            <Meter value={cpuLoad ?? 0} history={cpuHistory} chart={chart} />
          </div>
          <div className="metric ram" title="Used JavaScript heap relative to the browser heap limit">
            <div className="metric-label"><MemoryStick size={17} />RAM · JS heap<b>{memoryMB === null ? "" : `${memoryMB} MB`}</b></div>
            <Meter value={memoryPercent} history={memoryHistory} chart={chart} />
          </div>
        </div>}
        <footer className="monitor-footer">
          <button title={timingLabel} aria-label={timingLabel} aria-pressed={view === "timing"}
            onClick={() => setView(view === "timing" ? "usage" : "timing")}>
            <Gauge size={15} />{view === "timing" ? "Page timing" : cores ? `${cores} logical cores` : "Browser session"}
          </button>
          <span title="Session uptime"><Clock3 size={14} />{time}</span>
        </footer>
      </div>
    </PokoWindow>
  );
}
