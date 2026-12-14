import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  bearingSignal,
  fitCurve,
  predict,
  fitBearing,
  evaluateBearing,
} from "../docs/bearing.mjs";

const { folds, summary } = JSON.parse(
  readFileSync(new URL("../docs/benchmark.json", import.meta.url)),
);
test("future snapshots cannot change the earlier bearing features", () => {
  const input = Array.from({ length: 16 }, (_, i) => [i + 1, 17 - i]);
  assert.deepEqual(
    bearingSignal([...input, [500, 200], [600, 800]]).slice(0, 7),
    bearingSignal(input),
  );
});
test("isotonic fitting pools ties and violations and clips extrapolation", () => {
  const rows = [1, 1, 2, 3].map((signal, i) => ({
    signal,
    time: [60, 80, 30, 50][i],
  }));
  const curve = fitCurve(rows, "time", false);
  assert.deepEqual(curve, [
    [1, 70],
    [3, 40],
  ]);
  assert.equal(predict(curve, 0), 70);
  assert.equal(predict(curve, 9), 40);
});
test("pooled regression does not depend on the order of tied signals", () => {
  const rows = [0.5, 0, 1, 1].map((score, i) => ({ signal: i ? 2 : 1, score }));
  const fit = fitCurve(rows, "score", true);
  assert.deepEqual(fit, [
    [1, 0.5],
    [2, 0.666667],
  ]);
  assert.deepEqual(fitCurve(rows.reverse(), "score", true), fit);
});
test("each replay is reproducible from the other 14 bearings", () => {
  assert.equal(new Set(folds.map((run) => run.id)).size, 15);
  for (const run of folds) {
    const model = fitBearing(
      folds.filter((r) => r !== run),
      run.id,
    );
    assert.deepEqual(model, run.model);
    assert.deepEqual(evaluateBearing(run, model), run.metrics);
  }
  assert.equal(
    summary.observations,
    folds.reduce((n, r) => n + r.signal.length - 1, 0),
  );
  assert.equal(
    summary.early + summary.detected,
    folds.filter((r) => r.metrics.lead !== null).length,
  );
});
