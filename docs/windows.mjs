import { prepare, recover, validate } from "./solver.mjs";

// Preserve the range endpoints, the first and last idle slots and as many
// exact operation boundaries as fit. Sample interior minutes only after those.
function sampleStarts(feasible, idle, boundaries, limit) {
  if (feasible.length <= limit) return feasible;
  const selected = new Set([feasible[0], feasible.at(-1)]);
  if (idle.size) {
    const gaps = [...idle];
    selected.add(gaps[0]);
    selected.add(gaps.at(-1));
  }
  for (const pool of [feasible.filter((t) => boundaries.has(t)), feasible]) {
    const remaining = pool.filter((t) => !selected.has(t));
    const count = Math.min(limit - selected.size, remaining.length);
    for (let i = 0; i < count; i++) {
      const index = Math.floor(((i + 0.5) * remaining.length) / count);
      selected.add(remaining[index]);
    }
  }
  return [...selected];
}

// All inputs are shift minutes. The bounds apply to the start, inclusively.
// A job starting at the maintenance boundary may wait or move, but a job
// already running on that machine must be allowed to finish first.
export function maintenanceWindows(orders, options, policy = "priority") {
  const { machine, duration, earliest, latest } = options ?? {};
  if (
    !Number.isInteger(earliest) ||
    !Number.isInteger(latest) ||
    earliest < 0 ||
    latest > 959 ||
    earliest > latest
  )
    throw Error("Choose ordered start bounds from 08:00 through 23:59.");
  validate(orders, { machine, start: earliest, duration }, policy);
  const prepared = prepare(orders);
  const operations = prepared.baseline.ops.filter(
    (op) => op.machine === machine,
  );
  const boundaries = new Set();
  for (const op of operations) {
    boundaries.add(op.start);
    boundaries.add(op.end);
    boundaries.add(op.start - duration);
  }

  const feasible = [];
  const idle = new Set();
  for (let t = earliest; t <= latest; t++) {
    if (operations.some((op) => op.start < t && t < op.end)) continue;
    feasible.push(t);
    if (!operations.some((op) => op.start < t + duration && t < op.end))
      idle.add(t);
  }

  // A full beam search per minute is expensive on large order books.
  const limit = orders.length <= 10 ? 13 : 7;
  const starts = sampleStarts(feasible, idle, boundaries, limit);
  const windows = starts.map((start) => {
    const outage = { machine, start, duration };
    const { recovery, disrupted } = recover(orders, outage, prepared, policy);
    return {
      ...outage,
      end: start + duration,
      idle: idle.has(start),
      late: recovery.late,
      minutes: recovery.minutes,
      penalty: recovery.penalty,
      moves: recovery.moves,
      span: recovery.span,
      queued: disrupted.minutes,
      queuedLate: disrupted.late,
      queuedSpan: disrupted.span,
    };
  });

  windows.sort(
    (a, b) =>
      (policy === "deadlines" ? a.late - b.late : 0) ||
      a.penalty - b.penalty ||
      a.late - b.late ||
      a.moves - b.moves ||
      a.span - b.span ||
      Number(b.idle) - Number(a.idle) ||
      a.start - b.start,
  );
  return {
    windows,
    feasibleCount: feasible.length,
    sampled: feasible.length > windows.length,
  };
}
