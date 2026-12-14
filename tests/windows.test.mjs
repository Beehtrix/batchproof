import test from "node:test";
import assert from "node:assert/strict";
import { demo, solve } from "../docs/solver.mjs";
import { maintenanceWindows } from "../docs/windows.mjs";

const orders = [{ ...demo[0], times: [20, 20, 20], due: 60 }];
const options = { machine: 4, duration: 10, earliest: 0, latest: 80 };

test("sampled windows include exact boundaries and avoid mid-operation starts", () => {
  // Packing runs from minute 40 to 60, so only 41 through 59 are excluded.
  const { windows, feasibleCount, sampled } = maintenanceWindows(
    orders,
    options,
  );
  assert.equal(feasibleCount, 62);
  assert.equal(sampled, true);
  assert.equal(windows.length, 13);
  assert.equal(new Set(windows.map((w) => w.start)).size, windows.length);
  for (const t of [0, 30, 40, 60, 80])
    assert.ok(windows.some((w) => w.start === t));
  for (const w of windows) {
    assert.ok(w.start <= 40 || w.start >= 60);
    assert.equal(w.idle, w.end <= 40 || w.start >= 60);
  }
  assert.equal(windows[0].start, 0);
  assert.equal(windows.find((w) => w.start === 40).minutes, 10);
});

test("an interval entirely inside a running operation has no safe start", () => {
  const result = maintenanceWindows(orders, {
    ...options,
    earliest: 41,
    latest: 59,
  });
  assert.deepEqual(result, { windows: [], feasibleCount: 0, sampled: false });
});

test("all starts in a short interval are evaluated with the selected policy", () => {
  const input = { ...options, earliest: 32, latest: 34 };
  for (const policy of ["priority", "fixed", "deadlines"]) {
    const { windows, sampled } = maintenanceWindows(orders, input, policy);
    assert.equal(sampled, false);
    assert.deepEqual(
      windows.map((w) => w.start),
      [32, 33, 34],
    );
    for (const w of windows) {
      const { disrupted, recovery } = solve(orders, w, policy);
      assert.equal(w.queued, disrupted.minutes);
      assert.equal(w.queuedLate, disrupted.late);
      assert.equal(w.queuedSpan, disrupted.span);
      for (const field of ["late", "minutes", "moves", "span", "penalty"])
        assert.equal(w[field], recovery[field]);
    }
  }
});

test("recommendations respect the policy while preserving work in progress", () => {
  const input = { machine: 0, duration: 60, earliest: 30, latest: 250 };
  const priority = maintenanceWindows(demo, input).windows;
  const deadlines = maintenanceWindows(demo, input, "deadlines").windows;
  const fixed = maintenanceWindows(demo, input, "fixed").windows;
  assert.ok(priority[0].penalty < deadlines[0].penalty);
  assert.ok(deadlines[0].late < priority[0].late);
  assert.ok(fixed.every((w) => w.moves === 0));
  for (const w of priority) {
    const { recovery } = solve(demo, w);
    for (const op of recovery.ops.filter((op) => op.machine === w.machine))
      assert.ok(op.end <= w.start || op.start >= w.end);
  }
});

test("a single allowed minute is honored and malformed inputs are rejected", () => {
  const single = { ...options, earliest: 60, latest: 60 };
  assert.equal(maintenanceWindows(orders, single).windows[0].start, 60);
  for (const invalid of [
    { earliest: 61 },
    { latest: 960 },
    { earliest: -1 },
    { latest: 61.5 },
    { machine: 5 },
    { duration: 0 },
  ])
    assert.throws(() => maintenanceWindows(orders, { ...single, ...invalid }));
  assert.throws(() => maintenanceWindows(orders, options, "other"));
  assert.throws(() => maintenanceWindows([], options));
});
