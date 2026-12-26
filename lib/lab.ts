export const stages = ["Source", "Check", "Build", "Deploy", "Probe"] as const;
export const maxPods = 5;

type LabEvent = { tag: string; message: string };
export type LabState = {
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
  | { type: "port" | "run"; badProbe: boolean }
  | { type: "scale"; replicas: number }
  | { type: "advance" | "cancel" | "rollback" };

export const initialLab: LabState = {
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
  return lab.status === "failed" || (lab.previous !== null && lab.status !== "running");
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
