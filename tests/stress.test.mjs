import { test } from "node:test";
import assert from "node:assert/strict";
import { solve, stressTest, demo } from "../docs/solver.mjs";
for (const duration of [1, 37, 120, 479, 480]) {
  test("stress estimates stay feasible around " + duration + " minutes", () => {
    const outage = { machine: 0, start: 30, duration };
    const orders = demo.slice(0, 3);
    const scenarios = [...stressTest(orders, outage)];
    assert.equal(new Set(scenarios.map((s) => s.duration)).size, 7);
    assert.ok(scenarios.some((s) => s.duration === duration));
    for (const s of scenarios) {
      const { recovery, disrupted } = solve(orders, {
        ...outage,
        duration: s.duration,
      });
      assert.equal(s.replanned, recovery.minutes);
      assert.equal(s.queued, disrupted.minutes);
      assert.equal(s.finish, recovery.span);
    }
  });
}
