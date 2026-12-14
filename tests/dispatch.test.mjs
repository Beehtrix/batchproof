import test from "node:test";
import assert from "node:assert/strict";
import { demo, solve } from "../docs/solver.mjs";
import { instructions } from "../docs/dispatch.mjs";
test("dispatch reconciles every machine move and interrupted job", () => {
  const plan = solve(demo, { machine: 0, start: 30, duration: 120 });
  const tasks = instructions(plan);
  assert.equal(tasks.length, 24);
  assert.equal(tasks.filter((t) => t.moved).length, plan.recovery.moves);
  const interrupted = tasks.filter((t) => t.interrupted);
  assert.equal(interrupted.length, 1);
  assert.equal(
    interrupted[0].end - interrupted[0].start,
    interrupted[0].order.times[0] + 120,
  );
  for (const t of tasks) assert.equal(t.order.id, demo[t.job].id);
});
