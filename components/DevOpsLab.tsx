"use client";

import { useEffect, useRef } from "react";
import {
  Box, Check, FileCheck2, FlaskConical, GitBranch, HeartPulse, LoaderCircle,
  Minus, Play, Plus, Rocket, RotateCcw, Server, Square, Terminal, X,
  ArrowRight, ChevronLeft, Search, Siren, Star, TriangleAlert
} from "lucide-react";
import { PokoWindow } from "@/components/PokoWindow";
import type { LabSession } from "@/hooks/useDevOpsLab";
import { canRollback, labStatus, maxPods, podNames, podStatus, readyPods, repairs, scenario, stages, type LabState } from "@/lib/lab";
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
  const ready = readyPods(lab);
  return (
    <div className={styles.cluster}>
      <div className={styles.clusterHeader}>
        <h3><Server size={16} /> Service <code>:3000</code></h3>
        <span>v{lab.version}</span>
        {lab.drill ? <output className={styles.readiness} data-healthy={ready === lab.replicas}>
          {ready} / {lab.replicas} ready
        </output> : <div className={styles.stepper}>
          <button title="Remove pod" aria-label="Remove pod" disabled={lab.replicas === 1}
            onClick={() => dispatch({ type: "scale", replicas: lab.replicas - 1 })}><Minus size={14} /></button>
          <output>{lab.replicas} / {lab.replicas} ready</output>
          <button title="Add pod" aria-label="Add pod" disabled={lab.replicas === maxPods}
            onClick={() => dispatch({ type: "scale", replicas: lab.replicas + 1 })}><Plus size={14} /></button>
        </div>}
      </div>
      <ul className={styles.pods} aria-label="Service pods">
        {podNames(lab).map((name) => {
          const status = podStatus(lab, name);
          return (
            <li key={name} data-unready={status !== "Ready"} title={`${name} · poko-portfolio:v${lab.version} · ${status}`}>
              <img key={`${lab.version}-${status}`} src="/images/poko-shell.svg" width={49} height={42} alt="" draggable={false} />
              {status !== "Ready" && <TriangleAlert size={14} aria-hidden="true" />}
              <span>{name}<small className="sr-only"> {status}</small></span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function OnCall({ lab, dispatch }: LabSession) {
  const heading = useRef<HTMLHeadingElement>(null);
  const { drill } = lab;
  useEffect(() => {
    if (heading.current?.closest(".poko-window.active:not([inert])")) heading.current.focus({ preventScroll: true });
  }, [drill?.phase]);
  if (!drill) return null;
  const fault = scenario(lab);
  const { phase, mistakes, feedback } = drill;
  const recovered = phase === "resolved";
  const act = (command: string) => dispatch({ type: "incident", command });
  return (
    <>
      <div className={styles.toolbar}>
        <button className={styles.back} onClick={() => act("reset")} title="End drill and return to pipeline">
          <ChevronLeft size={16} />Pipeline
        </button>
        <strong className={styles.tally}><Star size={16} fill="#ffdb8e" />{lab.solved} solved</strong>
      </div>
      <Cluster lab={lab} dispatch={dispatch} />
      <div className={styles.drill} data-resolved={recovered}>
        <div className={styles.headline}>
          {recovered ? <Star className={styles.star} size={26} fill="#ffdb8e" /> : <Siren size={21} />}
          <div>
            <small>On-call #{recovered ? lab.solved : lab.solved + 1} / web-01 · {labStatus(lab)}</small>
            <h3 tabIndex={-1} ref={heading}>{recovered ? "Service recovered" : phase === "patched" ? "Readiness pending" : fault.reason}</h3>
          </div>
        </div>
        <div role="status" aria-atomic="true">
          {phase === "diagnosed" && mistakes > 0 && <p>{fault.log}</p>}
          <p key={mistakes} className={phase === "diagnosed" && mistakes ? styles.miss : undefined}>{feedback}</p>
        </div>
        <div className={styles.repairs}>
          {phase === "alert" && <button className={styles.run} onClick={() => act("inspect")}><Search size={16} />Inspect pod</button>}
          {phase === "diagnosed" && Object.entries(repairs).map(([id, label]) => (
            <button key={id} onClick={() => act(id)}>{label}</button>
          ))}
          {phase === "patched" && <button className={styles.run} onClick={() => act("verify")}><HeartPulse size={16} />Verify service</button>}
          {recovered && <>
            <b>{mistakes ? `${mistakes + 1} attempts` : "First try!"}</b>
            <button className={styles.run} onClick={() => act("start")}>Next drill<ArrowRight size={16} /></button>
          </>}
        </div>
      </div>
    </>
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
  const launcher = useRef<HTMLButtonElement>(null);
  const drilling = !!lab.drill;
  const wasDrilling = useRef(drilling);
  useEffect(() => {
    if (wasDrilling.current && !drilling && props.active) launcher.current?.focus();
    wasDrilling.current = drilling;
  }, [drilling, props.active]);
  const { badProbe } = lab;
  const running = lab.status === "running";
  const failed = lab.status === "failed";

  return (
    <PokoWindow key={props.layoutVersion} {...props} id="lab" title="DevOps Lab"
      actions={<span className={styles.sim}><FlaskConical size={14} />Simulation</span>}>
      <div className={styles.lab}>
        <div className={styles.content}>
          {lab.drill ? <OnCall lab={lab} dispatch={dispatch} /> : <>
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
          </>}
          <div className={styles.logTitle}>
            <h3><Terminal size={16} />Event log</h3>
            {!lab.drill && <button ref={launcher} disabled={running || failed}
              title={running || failed ? "Complete or roll back the release first" : "Simulate a service incident"}
              onClick={() => dispatch({ type: "incident", command: "start" })}>
              <Siren size={15} />On-call drill
            </button>}
          </div>
          <EventLog events={lab.events} />
        </div>
      </div>
    </PokoWindow>
  );
}
