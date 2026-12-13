// Usage: node research/train.mjs path/to/xjtu_features.csv
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import {
  bearingSignal,
  fitBearing,
  evaluateBearing,
} from "../docs/bearing.mjs";

const csv = readFileSync(process.argv[2]);
const sha256 = createHash("sha256").update(csv).digest("hex");
if (
  sha256 !== "d62b2f2cd69779436441dd994d692aa6e6409e6e0e12c2c6cdb92e4ebbb703ea"
)
  throw Error("Expected the pinned XJTU-SY feature table. See README.");
const groups = new Map();
for (const line of csv.toString().trim().split(/\r?\n/).slice(1)) {
  const [, regime, id, snapshot, , axis, , rms] = line.split(",");
  if (!groups.has(id)) groups.set(id, { id, regime, samples: [] });
  const { samples } = groups.get(id);
  const index = Number(snapshot) - 1;
  samples[index] ??= [null, null];
  samples[index][axis === "H" ? 0 : 1] = Number(rms);
}
const runs = Array.from(groups.values(), ({ id, regime, samples }) => {
  for (const pair of samples)
    if (!pair || !pair.every((value) => Number.isFinite(value) && value > 0))
      throw Error("Incomplete run " + id);
  return { id, regime, signal: bearingSignal(samples) };
});
const folds = runs.map((run) => {
  const model = fitBearing(runs, run.id);
  return { ...run, model, metrics: evaluateBearing(run, model) };
});
const average = (field) =>
  folds.reduce((sum, r) => sum + r.metrics[field], 0) / folds.length;
const observations = folds.reduce((n, r) => n + r.metrics.count, 0);
const pooled = (field) =>
  folds.reduce((n, r) => n + r.metrics.count * r.metrics[field], 0) /
  observations;
const summary = {
  runs: folds.length,
  observations,
  mae: average("mae"),
  baseline: average("baseline"),
  pooledMae: pooled("mae"),
  pooledBaseline: pooled("baseline"),
  detected: folds.filter((r) => r.metrics.lead !== null && !r.metrics.early)
    .length,
  early: folds.filter((r) => r.metrics.early).length,
};
console.table(folds.map(({ id, metrics }) => ({ id, ...metrics })));
console.log(summary);
// One line per held-out bearing keeps the generated asset easy to diff.
const result =
  '{"summary":' +
  JSON.stringify(summary) +
  ',"folds":[\n' +
  folds.map((f) => JSON.stringify(f)).join(",\n") +
  "\n]}\n";
writeFileSync(new URL("../docs/benchmark.json", import.meta.url), result);
