const MINUTE = 60_000;
const WINDOW = 8;

function median(values) {
  const sorted = values.slice().sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

// Theil–Sen uses the median over all distinct pairs and actual elapsed time.
// Estimate the trend line at the latest observation to reduce spike sensitivity.
function fit(recent) {
  const last = recent.at(-1).observedAt;
  const slopes = [];
  for (let i = 0; i < recent.length; i++) {
    for (let j = i + 1; j < recent.length; j++) {
      const elapsed = (recent[j].observedAt - recent[i].observedAt) / MINUTE;
      slopes.push((recent[j].vibration - recent[i].vibration) / elapsed);
    }
  }
  const slope = median(slopes);
  const levels = recent.map(
    (s) => s.vibration + slope * ((last - s.observedAt) / MINUTE),
  );
  const level = median(levels);
  const residual = median(levels.map((v) => Math.abs(v - level)));
  return {
    slope,
    level,
    residual,
    span: (last - recent[0].observedAt) / MINUTE,
    agreement: slopes.filter((v) => v > 0).length / slopes.length,
  };
}

/**
 * Assess one machine's chronological, good-quality running samples.
 * Vibration, baseline, threshold and the user's service limit are RMS mm/s.
 * Slope is mm/s per minute. Minutes estimates time to that service limit,
 * rounded to whole minutes, or null when evidence is insufficient.
 * The anomaly cutoff and forecast gates are transparent monitoring heuristics.
 */
export function assessTrend(samples, limit) {
  if (limit !== undefined && (!Number.isFinite(limit) || limit <= 0))
    throw Error("Provide a positive vibration limit.");
  if (!Array.isArray(samples)) throw Error("Provide a vibration history.");

  let start = 0;
  for (let i = 0; i < samples.length; i++) {
    const sample = samples[i];
    if (
      !Number.isSafeInteger(sample?.observedAt) ||
      sample.observedAt < 0 ||
      !Number.isFinite(sample.vibration) ||
      sample.vibration <= 0
    )
      throw Error("Check observation times and positive RMS vibration values.");
    if (i === 0) continue;
    const elapsed = sample.observedAt - samples[i - 1].observedAt;
    if (elapsed <= 0) throw Error("Observation times must strictly increase.");
    if (elapsed > 2 * MINUTE) start = i;
  }
  const count = samples.length - start;
  const result = {
    status: start ? "gap" : "insufficient",
    count,
    baseline: null,
    threshold: null,
    slope: null,
    minutes: null,
    anomaly: false,
  };
  // Two consecutive limit readings warrant review even during warm-up.
  const breached =
    limit !== undefined &&
    count >= 2 &&
    samples.slice(-2).every((s) => s.vibration >= limit);
  if (breached) {
    result.status = "limit";
    result.minutes = 0;
  }
  if (count < 2 * WINDOW) return result;

  const initial = samples.slice(start, start + WINDOW).map((s) => s.vibration);
  result.baseline = median(initial);
  const mad = median(initial.map((n) => Math.abs(n - result.baseline)));
  // A relative floor keeps tiny changes in a steady baseline from firing.
  const margin = Math.max(4.5 * mad, 0.1 * result.baseline);
  result.threshold = result.baseline + margin;
  result.anomaly = samples
    .slice(-3)
    .every((s) => s.vibration > result.threshold);
  const { slope, level, residual, span, agreement } = fit(
    samples.slice(-WINDOW),
  );
  result.slope = slope;
  if (breached) return result;

  result.status = result.anomaly ? "elevated" : "stable";
  const gain = slope * span;
  if (
    limit === undefined ||
    !result.anomaly ||
    agreement < 0.8 ||
    gain < Math.max(margin, 4 * residual) ||
    samples.at(-1).vibration >= limit ||
    level >= limit
  )
    return result;

  const minutes = (limit - level) / slope;
  if (minutes > Math.min(240, 4 * span)) return result;
  result.status = "rising";
  result.minutes = Math.max(1, Math.round(minutes));
  return result;
}
