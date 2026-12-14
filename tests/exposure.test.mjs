import test from "node:test";
import assert from "node:assert/strict";
import { solve, demo, exposure } from "../docs/solver.mjs";

// Independent minute-by-minute replay of fixed queues for the risk model.
function replay(plan, extra) {
  const { orders, outage, recovery } = plan;
  const machines = [0, 0, 0, 0, 0];
  const finish = orders.map(() => 0);
  for (const op of recovery.ops.slice().sort((a, b) => a.start - b.start)) {
    const { machine, job, step } = op;
    const start = Math.max(op.start, machines[machine], finish[job]);
    let end = start + orders[job].times[step];
    const restart = outage.start + outage.duration + extra;
    if (machine === outage.machine && end > outage.start && start < restart) {
      end += restart - Math.max(outage.start, start);
    }
    machines[machine] = finish[job] = end;
  }
  return finish;
}
for (let machine = 0; machine < 5; machine++) {
  test("repair uncertainty matches queue replay on machine " + machine, () => {
    const plan = solve(demo, { machine, start: 75, duration: 90 });
    const maximum = 65;
    const { shipments, expectedMinutes, expectedLate } = exposure(
      plan,
      maximum,
    );
    let minutes = 0,
      late = 0;
    for (let duration = 0; duration <= maximum; duration++) {
      const finish = replay(plan, duration);
      finish.forEach((end, i) => {
        if (duration === maximum) assert.equal(shipments[i].end, end);
        minutes += Math.max(0, end - demo[i].due);
        if (end > demo[i].due) late++;
      });
    }
    assert.ok(Math.abs(expectedMinutes - minutes / (maximum + 1)) < 1e-8);
    assert.ok(Math.abs(expectedLate - late / (maximum + 1)) < 1e-8);
    assert.equal(exposure(plan, 0).expectedMinutes, plan.recovery.minutes);
  });
}
