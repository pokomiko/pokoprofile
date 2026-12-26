import assert from "node:assert/strict";
import test from "node:test";
import {
  canRollback, initialLab, labReducer, labStatus, maxPods, podStatus, readyPods, stages
} from "../lib/lab.ts";

const incident = (state, command) => labReducer(state, { type: "incident", command });
const deploy = (state, badProbe = false) => stages.reduce(
  (current) => labReducer(current, { type: "advance" }),
  labReducer(state, { type: "run", badProbe })
);

for (const replicas of [1, 2, maxPods]) {
  test(`drills rotate and restore readiness with ${replicas} replicas`, () => {
    const scenarios = [
      ["CrashLoopBackOff", "config", "image"],
      ["OOMKilled", "memory", "config"],
      ["ImagePullBackOff", "image", "memory"]
    ];
    let lab = { ...initialLab, replicas };
    for (let i = 0; i < 9; i++) {
      const [reason, fix, wrong] = scenarios[i % scenarios.length];
      lab = incident(lab, "start");
      assert.equal(labStatus(lab), replicas === 1 ? "Unavailable" : "Degraded");
      assert.match(lab.drill.feedback, [/startup/, /kernel/, /pull/][i % scenarios.length]);
      assert.equal(readyPods(lab), replicas - 1);
      assert.equal(podStatus(lab, "web-01"), reason);
      if (replicas > 1) assert.equal(podStatus(lab, "web-02"), "Ready");
      assert.equal(incident(lab, fix), lab);
      assert.equal(incident(lab, "verify"), lab);
      lab = incident(lab, "inspect");
      assert.match(lab.drill.feedback, [/container log/, /Last termination/, /Kubelet event/][i % scenarios.length]);
      lab = incident(lab, wrong);
      assert.equal(lab.drill.mistakes, 1);
      assert.equal(podStatus(lab, "web-01"), reason);
      lab = incident(lab, fix);
      assert.equal(podStatus(lab, "web-01"), "Starting");
      assert.equal(readyPods(lab), replicas - 1);
      lab = incident(lab, "verify");
      assert.equal(incident(lab, "verify"), lab);
      assert.equal(lab.solved, i + 1);
      assert.equal(labStatus(lab), "Recovered");
      assert.equal(readyPods(lab), replicas);
      assert.ok(lab.events.length <= 30);
    }
  });
}

test("an incident cannot interrupt a rollout or a failed probe", () => {
  const running = labReducer(initialLab, { type: "run", badProbe: false });
  const failed = deploy(initialLab, true);
  assert.equal(failed.status, "failed");
  for (const lab of [running, failed]) assert.equal(incident(lab, "start"), lab);
});

test("resetting a drill preserves the release and rollback target", () => {
  const release = deploy(initialLab);
  const drill = incident(release, "start");
  assert.equal(canRollback(drill), false);
  for (const action of [{ type: "run", badProbe: false }, { type: "scale", replicas: 4 }, { type: "rollback" }]) {
    assert.equal(labReducer(drill, action), drill);
  }
  const restored = incident(drill, "reset");
  assert.equal(restored.drill, null);
  assert.equal(restored.solved, 0);
  assert.equal(readyPods(restored), release.replicas);
  assert.equal(restored.version, 2);
  assert.equal(canRollback(restored), true);
  assert.equal(labReducer(restored, { type: "rollback" }).version, 1);
});
