export const stages = ["Source", "Check", "Build", "Deploy", "Probe"] as const;
export const maxPods = 5;

export const drills = [
  {
    reason: "CrashLoopBackOff", fix: "config",
    alert: "web-01 keeps exiting during startup. Restart delayed.",
    log: "Previous container log: app exited because APP_MODE is missing from ConfigMap web-env."
  },
  {
    reason: "OOMKilled", fix: "memory",
    alert: "The kernel terminated the container on web-01.",
    log: "Last termination: exit 137 (OOMKilled). Peak demand 192 MiB, container limit 128 MiB."
  },
  {
    reason: "ImagePullBackOff", fix: "image",
    alert: "web-01 could not pull its image. Container not started.",
    log: "Kubelet event: manifest unknown for poko-portfolio:missing-tag."
  }
] as const;

export const repairs = {
  config: "Restore ConfigMap",
  memory: "Raise limit to 256 MiB",
  image: "Pin stable image"
};
export const incidentCommands = ["start", "inspect", ...Object.keys(repairs), "verify", "reset"];

type Drill = {
  phase: "alert" | "diagnosed" | "patched" | "resolved";
  mistakes: number;
  feedback: string;
};

type LabEvent = { tag: string; message: string };
export type LabState = {
  drill: Drill | null;
  solved: number;
  replicas: number;
  version: number;
  previous: number | null;
  attempt: number;
  status: "idle" | "running" | "failed" | "deployed" | "restored" | "cancelled";
  stage: number;
  badProbe: boolean;
  events: LabEvent[];
};

export type LabAction =
  | { type: "incident"; command: string }
  | { type: "port" | "run"; badProbe: boolean }
  | { type: "scale"; replicas: number }
  | { type: "advance" | "cancel" | "rollback" };

export const initialLab: LabState = {
  drill: null,
  solved: 0,
  replicas: 2,
  version: 1,
  previous: null,
  attempt: 1,
  status: "idle",
  stage: 0,
  badProbe: false,
  events: [
    { tag: "Service", message: "poko-portfolio:3000 selects 2 ready pods." },
    { tag: "Probe", message: "GET / on port 3000 returned 200 OK." }
  ]
};

export function labStatus(lab: LabState) {
  if (lab.drill) {
    if (lab.drill.phase === "resolved") return "Recovered";
    if (lab.drill.phase === "patched") return "Pending";
    return readyPods(lab) === 0 ? "Unavailable" : "Degraded";
  }
  switch (lab.status) {
    case "running": return `${stages[lab.stage]}...`;
    case "failed": return "Probe failed";
    case "deployed": return "Deployed";
    case "restored": return "Rolled back";
    case "cancelled": return "Cancelled";
    case "idle": return "Ready";
  }
}

export function podNames(lab: LabState) {
  return Array.from({ length: lab.replicas }, (_, i) => `web-0${i + 1}`);
}

export function canRollback(lab: LabState) {
  return !lab.drill && (lab.status === "failed" || (lab.previous !== null && lab.status !== "running"));
}

export function scenario(lab: LabState) {
  const index = lab.drill?.phase === "resolved" ? lab.solved - 1 : lab.solved;
  return drills[index % drills.length];
}

export function readyPods(lab: LabState) {
  return lab.replicas - (lab.drill && lab.drill.phase !== "resolved" ? 1 : 0);
}

export function podStatus(lab: LabState, name: string) {
  if (name !== "web-01" || readyPods(lab) === lab.replicas) return "Ready";
  return lab.drill?.phase === "patched" ? "Starting" : scenario(lab).reason;
}

// The exercise temporarily takes one replica out of service, without replacing
// the release history or changing the original replica count.
function incident(lab: LabState, command: string): LabState {
  const { drill, solved } = lab;
  if (command === "start" && (!drill || drill.phase === "resolved")) {
    if (lab.status === "running" || lab.status === "failed") return lab;
    const feedback = drills[solved % drills.length].alert;
    return record(lab, { drill: { phase: "alert", mistakes: 0, feedback } }, "Alert", feedback);
  }
  if (!drill) return lab;
  if (command === "reset") return record(lab, { drill: null }, "Lab", "Drill closed. Sandbox restored.");
  const fault = scenario(lab);
  if (command === "inspect" && drill.phase === "alert") {
    return record(lab, { drill: { ...drill, phase: "diagnosed", feedback: fault.log } }, "Inspect", fault.log);
  }
  if (drill.phase === "diagnosed" && Object.hasOwn(repairs, command)) {
    if (command !== fault.fix) {
      const feedback = `${repairs[command as keyof typeof repairs]}: still ${fault.reason}. Change reverted.`;
      return record(lab, { drill: { ...drill, mistakes: drill.mistakes + 1, feedback } }, "Error", feedback);
    }
    const feedback = `${repairs[fault.fix]} applied. Replacement pod awaiting readiness check.`;
    return record(lab, { drill: { ...drill, phase: "patched", feedback } }, "Patch", feedback);
  }
  if (command === "verify" && drill.phase === "patched") {
    const feedback = "Readiness probe on web-01: GET / returned 200 OK. Traffic restored.";
    return record(lab, { solved: solved + 1, drill: { ...drill, phase: "resolved", feedback } }, "Ready", feedback);
  }
  return lab;
}

function record(lab: LabState, changes: Partial<LabState>, tag: string, message: string): LabState {
  return { ...lab, ...changes, events: [...lab.events.slice(-29), { tag, message }] };
}

function startStage(lab: LabState, stage: number): LabState {
  const tag = stages[stage];
  const messages = {
    Source: `Checking out main for v${lab.attempt}.`,
    Check: "Running npm run typecheck.",
    Build: `Building image poko-portfolio:v${lab.attempt}.`,
    Deploy: `Starting v${lab.attempt}. Web server listens on :3000.`,
    Probe: `Readiness probe: GET / on port ${lab.badProbe ? 8080 : 3000}.`
  };
  return record(lab, { stage }, tag, messages[tag]);
}

// Only a successful readiness probe switches traffic to the candidate release.
export function labReducer(lab: LabState, action: LabAction): LabState {
  const { status, attempt, version } = lab;
  if (action.type === "incident") return incident(lab, action.command);
  if (lab.drill) return lab;
  switch (action.type) {
    case "port":
      return status === "running" ? lab : { ...lab, badProbe: action.badProbe };
    case "scale": {
      const n = action.replicas;
      if (!Number.isInteger(n) || n < 1 || n > maxPods || n === lab.replicas) return lab;
      return record(lab, { replicas: n }, "Scale", `v${version}: ${lab.replicas} -> ${n} ready replicas.`);
    }
    case "run": {
      if (status === "running") return lab;
      return startStage({ ...lab, status: "running", attempt: attempt + 1, badProbe: action.badProbe }, 0);
    }
    case "advance": {
      if (status !== "running") return lab;
      const stage = lab.stage + 1;
      if (stage < stages.length) return startStage(lab, stage);
      if (lab.badProbe) {
        return record(lab, { status: "failed" }, "Error",
          `Connection refused on :8080. v${version} still serves traffic.`);
      }
      return record(lab, { status: "deployed", previous: version, version: attempt },
        "Ready", `200 OK. Switched traffic to v${attempt}.`);
    }
    case "cancel":
      if (status !== "running") return lab;
      return record(lab, { status: "cancelled" }, "Cancel", `Stopped rollout. v${version} still serves traffic.`);
    case "rollback": {
      if (!canRollback(lab)) return lab;
      const target = status === "failed" ? version : lab.previous ?? version;
      return record(lab, { status: "restored", version: target, previous: null, badProbe: false },
        "Restore", `Rolled back to v${target}. GET / on :3000 returned 200 OK.`);
    }
  }
}
