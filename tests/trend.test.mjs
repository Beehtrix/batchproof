import test from "node:test";
import assert from "node:assert/strict";
import { assessTrend } from "../docs/trend.mjs";

const baseline = [1, 1.02, 0.98, 1, 1.01, 1, 0.99, 1];
const ramp = [1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8];
test("an unconfigured machine can flag drift without inventing a service limit", () => {
  const result = assessTrend(history([...baseline, ...ramp]));
  assert.equal(result.status, "elevated");
  assert.equal(result.minutes, null);
});
function history(values, seconds = 60) {
  return values.map((vibration, i) => ({
    observedAt: i * seconds * 1000,
    vibration,
  }));
}

test("a sustained increase projects the specified service limit in clock minutes", () => {
  const values = [...baseline, ...ramp];
  const result = assessTrend(history(values), 3);
  assert.equal(result.status, "rising");
  assert.equal(result.anomaly, true);
  assert.equal(result.baseline, 1);
  assert.equal(result.threshold, 1.1);
  assert.ok(Math.abs(result.slope - 0.1) < 1e-8);
  assert.equal(result.minutes, 12);
  assert.equal(assessTrend(history(values, 30), 3).minutes, 6);
  const outlier = values.slice();
  outlier[2] = 15;
  outlier[11] = 15;
  assert.equal(assessTrend(history(outlier), 3).minutes, 12);
});

test("withhold projections for spikes, plateaus, noisy rises and remote targets", () => {
  const cases = [
    [Array(8).fill(1), "stable"],
    [[1, 1, 1, 1, 1, 1, 1, 10], "stable"],
    [Array(8).fill(1.5), "elevated"],
    [[1.2, 1.8, 1.3, 1.7, 1.25, 1.9, 1.4, 2], "elevated"],
    [[...ramp].reverse(), "stable"],
    [[...ramp.slice(0, 7), 12], "elevated"],
  ];
  for (const [tail, status] of cases) {
    const result = assessTrend(history([...baseline, ...tail]), 3);
    assert.equal(result.status, status);
    assert.equal(result.minutes, null);
  }
  const far = assessTrend(history([...baseline, ...ramp]), 10);
  assert.equal(far.status, "elevated");
  assert.equal(far.minutes, null);
});

test("require persistent breaches and keep a limit independent of learned baseline", () => {
  assert.equal(assessTrend(history([4]), 3).minutes, null);
  for (const values of [[3, 3], Array(16).fill(4)]) {
    const result = assessTrend(history(values), 3);
    assert.equal(result.status, "limit");
    assert.equal(result.minutes, 0);
  }
});

test("gaps restart calibration and prevent stale readings from influencing a fit", () => {
  assert.equal(assessTrend([], 3).status, "insufficient");
  assert.equal(assessTrend(history(baseline), 3).minutes, null);
  const series = history([...baseline, ...ramp]).map((sample) => ({
    ...sample,
    observedAt: sample.observedAt + 180_000,
  }));
  series.unshift({ observedAt: 0, vibration: 7 });
  const warmup = assessTrend(series.slice(0, 15), 3);
  assert.equal(warmup.status, "gap");
  assert.equal(warmup.count, 14);
  assert.equal(warmup.minutes, null);
  assert.equal(assessTrend(series, 3).minutes, 12);
});

test("reject invalid units, unordered or duplicate timestamps and missing data", () => {
  for (const value of [0, -1, NaN, Infinity, null, "1"]) {
    assert.throws(() => assessTrend([], value));
    assert.throws(() => assessTrend(history([value]), 3));
  }
  assert.throws(() => assessTrend(history([1, 1], 0), 3));
  assert.throws(() => assessTrend(history([1, 1]).reverse(), 3));
  assert.throws(() => assessTrend([null], 3));
});
