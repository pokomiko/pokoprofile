"use client";

import { useEffect, useRef } from "react";
import {
  Box, Check, FileCheck2, FlaskConical, GitBranch, HeartPulse, LoaderCircle,
  Minus, Play, Plus, Rocket, RotateCcw, Server, Square, Terminal, X
} from "lucide-react";
import { PokoWindow } from "@/components/PokoWindow";
import type { LabSession } from "@/hooks/useDevOpsLab";
import { canRollback, labStatus, maxPods, podNames, stages, type LabState } from "@/lib/lab";
import type { AppWindowProps } from "@/lib/types";
import styles from "./DevOpsLab.module.css";

const icons = { Source: GitBranch, Check: FileCheck2, Build: Box, Deploy: Rocket, Probe: HeartPulse };

function Pipeline({ lab }: { lab: LabState }) {
  const inProgress = lab.status === "running" || lab.status === "failed";
  return (
    <ol className={styles.pipeline} aria-label="Pipeline stages">
      {stages.map((name, index) => {
        const Icon = icons[name];
        const current = inProgress && index === lab.stage;
        const done = lab.status === "deployed" || (inProgress && index < lab.stage);
        const status = current ? lab.status : done ? "passed" : "pending";
        const Badge = current ? lab.status === "failed" ? X : LoaderCircle : Check;
        return (
          <li key={name} data-state={status} aria-current={current ? "step" : undefined}>
            <span className={styles.node}>
              <Icon size={21} />
              {(current || done) && <Badge className={styles.badge} size={16} strokeWidth={3} />}
            </span>
            {name}<span className="sr-only"> {status}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Cluster({ lab, dispatch }: LabSession) {
  return (
    <div className={styles.cluster}>
      <div className={styles.clusterHeader}>
        <h3><Server size={16} /> Service <code>:3000</code></h3>
        <span>v{lab.version}</span>
        <div className={styles.stepper}>
          <button title="Remove pod" aria-label="Remove pod" disabled={lab.replicas === 1}
            onClick={() => dispatch({ type: "scale", replicas: lab.replicas - 1 })}><Minus size={14} /></button>
          <output>{lab.replicas} / {lab.replicas} ready</output>
          <button title="Add pod" aria-label="Add pod" disabled={lab.replicas === maxPods}
            onClick={() => dispatch({ type: "scale", replicas: lab.replicas + 1 })}><Plus size={14} /></button>
        </div>
      </div>
      <ul className={styles.pods} aria-label="Ready pods">
        {podNames(lab).map((name) => (
          <li key={name} title={`${name} · poko-portfolio:v${lab.version} · Ready`}>
            <img key={lab.version} src="/images/poko-shell.svg" width={49} height={42} alt="" draggable={false} />
            <span>{name}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function EventLog({ events }: Pick<LabState, "events">) {
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [events]);

  return (
    <div className={styles.log} ref={log} role="log" aria-label="Simulation log" tabIndex={0}>
      {events.map(({ tag, message }, i) => (
        <div key={i} data-tag={tag}><b>{tag}</b><span>{message}</span></div>
      ))}
    </div>
  );
}

export function DevOpsLab({ lab, dispatch, ...props }: LabSession & AppWindowProps) {
  const { badProbe } = lab;
  const running = lab.status === "running";
  const failed = lab.status === "failed";

  return (
    <PokoWindow key={props.layoutVersion} {...props} id="lab" title="DevOps Lab"
      actions={<span className={styles.sim}><FlaskConical size={14} />Simulation</span>}>
      <div className={styles.lab}>
        <div className={styles.content}>
          <div className={styles.toolbar}>
            <div>
              <h3>poko-portfolio</h3>
              <div className={styles.meta}><GitBranch size={14} /> main <span>/</span> <b role="status" data-state={lab.status}>{labStatus(lab)}</b></div>
            </div>
            {running ? (
              <button className={styles.cancel} onClick={() => dispatch({ type: "cancel" })}>
                <Square size={14} /> Cancel
              </button>
            ) : (
              <button className={styles.run} onClick={() => dispatch({ type: "run", badProbe })}>
                <Play size={15} fill="currentColor" /> Run pipeline
              </button>
            )}
          </div>
          <Pipeline lab={lab} />
          <div className={styles.options}>
            <span>Probe port</span>
            <div className={styles.ports} role="group" aria-label="Readiness probe port">
              {[3000, 8080].map((value) => (
                <button key={value} aria-pressed={badProbe === (value === 8080)} disabled={running}
                  onClick={() => dispatch({ type: "port", badProbe: value === 8080 })}>{value}</button>
              ))}
            </div>
            <button className={styles.undo} disabled={!canRollback(lab)}
              onClick={() => dispatch({ type: "rollback" })}>
              <RotateCcw size={14} />Roll back
            </button>
          </div>
          {failed && <div className={styles.fault} role="alert">
            <span>Probe :8080 refused. The app listens on :3000.</span>
            <button onClick={() => dispatch({ type: "run", badProbe: false })}>Fix &amp; retry</button>
          </div>}
          <Cluster lab={lab} dispatch={dispatch} />
          <h3 className={styles.logTitle}><Terminal size={16} />Event log</h3>
          <EventLog events={lab.events} />
        </div>
      </div>
    </PokoWindow>
  );
}
