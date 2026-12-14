import test from "node:test";
import assert from "node:assert/strict";
import { solve, demo } from "../docs/solver.mjs";
test("recovery objectives share the original schedule and respect constraints", () => {
  const outage = { machine: 0, start: 30, duration: 120 };
  const standard = solve(demo, outage);
  const deadlines = solve(demo, outage, "deadlines");
  const fixed = solve(demo, outage, "fixed");
  assert.deepEqual(deadlines.baseline, standard.baseline);
  assert.deepEqual(fixed.baseline, standard.baseline);
  assert.equal(fixed.recovery.moves, 0);
  assert.ok(deadlines.recovery.late < standard.recovery.late);
  assert.ok(standard.recovery.penalty < deadlines.recovery.penalty);
  assert.throws(() => solve(demo, outage, "other"), /objective/);
});

test("repair buffer counts only remaining time on a paused operation", () => {
  const order = { ...demo[0], times: [20, 20, 20], due: 100 };
  const outage = { machine: 4, start: 50, duration: 30 };
  assert.deepEqual(solve([order], outage).repairMargins, [10]);
  assert.equal(solve([order], { ...outage, duration: 40 }).recovery.late, 0);
  assert.equal(solve([order], { ...outage, duration: 41 }).recovery.late, 1);
  assert.deepEqual(solve([order], { ...outage, start: 60 }).repairMargins, [
    null,
  ]);
});

for (let machine = 0; machine < 5; machine++) {
  test("feasible recovery on machine " + machine, () => {
    const outage = { machine, start: 65, duration: 100 };
    const { baseline, disrupted, recovery } = solve(demo, outage);
    assert.ok(recovery.penalty <= disrupted.penalty);
    for (const plan of [disrupted, recovery]) {
      assert.equal(plan.ops.length, demo.length * 3);
      for (const op of plan.ops) {
        assert.equal(Math.floor(op.machine / 2), op.step);
        const prior = plan.ops.find(
          (p) => p.job === op.job && p.step === op.step - 1,
        );
        assert.ok(op.start >= (prior?.end ?? 0));
        const paused = op.machine === machine && op.start < 65 && op.end > 65;
        if (op.machine === machine) assert.ok(op.start < 65 || op.start >= 165);
        assert.equal(
          op.end - op.start,
          demo[op.job].times[op.step] + (paused ? 100 : 0),
        );
        assert.ok(
          !plan.ops.some(
            (p) =>
              p !== op &&
              p.machine === op.machine &&
              p.start < op.end &&
              op.start < p.end,
          ),
        );
      }
      for (const old of baseline.ops.filter((p) => p.start < 65)) {
        const op = plan.ops.find(
          (p) => p.job === old.job && p.step === old.step,
        );
        assert.equal(op.start, old.start);
        assert.equal(op.machine, old.machine);
      }
    }
  });
}
test("reject duplicate IDs", () =>
  assert.throws(() => solve([demo[0], demo[0]], {}), /unique/));
