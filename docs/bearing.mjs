// The input is a rolling, dimensionless lab signal. Only current and past
// observations contribute to each value. Never use a run's final amplitude.
function median(numbers) {
  const values = numbers.slice().sort((a, b) => a - b);
  const i = Math.floor(values.length / 2);
  return values.length % 2 ? values[i] : (values[i - 1] + values[i]) / 2;
}

export function bearingSignal(samples) {
  if (samples.length < 11) throw Error("At least 11 paired samples required");
  const baseline = [0, 1].map((axis) =>
    median(samples.slice(0, 10).map((pair) => pair[axis])),
  );
  return samples.slice(9).map((_, i) => {
    const recent = samples.slice(i + 5, i + 10);
    const ratios = baseline.map(
      (level, axis) => median(recent.map((pair) => pair[axis])) / level,
    );
    return Math.round(100 * Math.max(...ratios)) / 100;
  });
}

// Pool adjacent violators. Higher vibration can only decrease the
// estimated time left, or increase the estimated share ending soon.
export function fitCurve(rows, field, increasing) {
  const sorted = rows.slice().sort((a, b) => a.signal - b.signal);
  const groups = [];
  for (const row of sorted) {
    const last = groups.at(-1);
    if (last && last.max === row.signal) {
      last.sum += row[field];
      last.count++;
    } else groups.push({ max: row.signal, sum: row[field], count: 1 });
  }
  const blocks = [];
  for (const group of groups) {
    blocks.push(group);
    while (blocks.length > 1) {
      const a = blocks.at(-2),
        b = blocks.at(-1);
      const difference = a.sum / a.count - b.sum / b.count;
      if (increasing ? difference < 0 : difference > 0) break;
      a.max = b.max;
      a.count += b.count;
      a.sum += b.sum;
      blocks.pop();
    }
  }
  return blocks.map(({ max, sum, count }) => [
    max,
    Number((sum / count).toFixed(6)),
  ]);
}
export function predict(curve, signal) {
  return (curve.find(([max]) => signal <= max) ?? curve.at(-1))[1];
}

export function fitBearing(runs, heldOut) {
  const rows = [];
  for (const run of runs) {
    if (run.id === heldOut) continue;
    // Exclude the terminal sample. Its presence is known only after the test.
    run.signal.slice(0, -1).forEach((signal, i) => {
      const left = run.signal.length - 1 - i;
      rows.push({ signal, time: Math.min(90, left), soon: Number(left <= 30) });
    });
  }
  if (!rows.length) throw Error("Training requires other bearings.");
  return {
    time: fitCurve(rows, "time", false),
    soon: fitCurve(rows, "soon", true),
    constant: median(rows.map((r) => r.time)),
  };
}

export function evaluateBearing(run, model) {
  let error = 0,
    constantError = 0,
    streak = 0,
    lead = null;
  const count = run.signal.length - 1;
  for (let i = 0; i < count; i++) {
    const left = count - i;
    const actual = Math.min(90, left);
    error += Math.abs(actual - predict(model.time, run.signal[i]));
    constantError += Math.abs(actual - model.constant);
    streak = predict(model.soon, run.signal[i]) >= 0.5 ? streak + 1 : 0;
    if (streak >= 3 && lead === null) lead = left;
  }
  return {
    count,
    mae: error / count,
    baseline: constantError / count,
    lead,
    early: lead !== null && lead > 30,
  };
}
