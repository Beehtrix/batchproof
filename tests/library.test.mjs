import test from "node:test";
import assert from "node:assert/strict";
import { inputs } from "../docs/library.mjs";
import { demo } from "../docs/solver.mjs";
const plan = { orders: demo, outage: { machine: 0, start: 30, duration: 120 } };
test("imports discard stored results and extraneous fields", () => {
  assert.deepEqual(
    inputs({
      ...plan,
      recovery: { late: -1 },
      orders: demo.map((o) => ({ ...o, extra: true })),
    }),
    { ...plan, policy: "priority" },
  );
});
test("reject invalid plans and times the studio cannot represent", () => {
  assert.throws(() => inputs(null));
  assert.throws(
    () => inputs({ ...plan, outage: { ...plan.outage, start: 960 } }),
    /same-day/,
  );
});
