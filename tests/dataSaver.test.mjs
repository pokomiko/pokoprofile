import assert from "node:assert/strict";
import test from "node:test";
import { shouldSave, watchDataSaver } from "../lib/dataSaver.ts";

test("manual choices take priority over automatic conditions", () => {
  for (const auto of [false, true]) {
    assert.equal(shouldSave("Auto", auto), auto);
    assert.equal(shouldSave("On", auto), true);
    assert.equal(shouldSave("Off", auto), false);
  }
});

test("Auto follows connection changes and releases both listeners", () => {
  const media = Object.assign(new EventTarget(), { matches: false });
  const connection = Object.assign(new EventTarget(), { effectiveType: "4g", saveData: false });
  const updates = [];
  const stop = watchDataSaver(media, { connection }, (value) => updates.push(value));
  for (const effectiveType of ["3g", "2g", "slow-2g", "4g"]) {
    connection.effectiveType = effectiveType;
    connection.dispatchEvent(new Event("change"));
  }
  connection.saveData = true;
  connection.dispatchEvent(new Event("change"));
  stop();
  connection.dispatchEvent(new Event("change"));
  media.dispatchEvent(new Event("change"));
  assert.deepEqual(updates, [false, true, true, true, false, true]);
});

test("compact mode works even without the Network Information API", () => {
  const media = Object.assign(new EventTarget(), { matches: true });
  const updates = [];
  const stop = watchDataSaver(media, {}, (value) => updates.push(value));
  media.matches = false;
  media.dispatchEvent(new Event("change"));
  stop();
  assert.deepEqual(updates, [true, false]);
});
