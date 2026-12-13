export const machines = [
  "Press A",
  "Press B",
  "Finisher A",
  "Finisher B",
  "Packing",
];
const stages = [[0, 1], [2, 3], [4]];
export const demo = [
  ["BP-104", "Atlas Coffee", 65, 35, 25, 180, 2],
  ["BP-105", "Studio North", 50, 45, 20, 160, 1],
  ["BP-106", "Field Notes", 80, 25, 30, 220, 2],
  ["BP-107", "Oak & Pine", 35, 40, 15, 240, 1],
  ["BP-108", "Forma Labs", 70, 50, 20, 300, 1],
  ["BP-109", "Bloom Market", 45, 30, 20, 280, 2],
  ["BP-110", "Paper Plane", 55, 35, 20, 330, 1],
  ["BP-111", "Common Goods", 60, 35, 25, 360, 1],
].map(([id, name, print, finish, pack, due, weight]) => ({
  id,
  name,
  times: [print, finish, pack],
  due,
  weight,
}));

export const policies = {
  priority: "Priority delay",
  deadlines: "Most on time",
  fixed: "Keep machines",
};
export function validate(orders, outage, policy = "priority") {
  if (typeof policy !== "string" || !Object.hasOwn(policies, policy))
    throw Error("Choose a supported recovery objective.");
  const valid = (n, min = 1, max = 1440) =>
    Number.isInteger(n) && n >= min && n <= max;
  if (!Array.isArray(orders) || !valid(orders.length, 1, 20))
    throw Error("Use 1 to 20 orders.");
  const ids = new Set();
  for (const job of orders) {
    if (
      !job ||
      [job.id, job.name].some(
        (s) => typeof s !== "string" || !s.trim() || s.length > 60,
      ) ||
      ids.has(job.id) ||
      !Array.isArray(job.times) ||
      job.times.length !== 3 ||
      !job.times.every((n) => valid(n, 1, 480)) ||
      !valid(job.due) ||
      !valid(job.weight, 1, 2)
    )
      throw Error(
        "Check unique IDs, names, stage minutes (1â€“480), due minutes (1â€“1440) and priority (1 or 2).",
      );
    ids.add(job.id);
  }
  if (
    !outage ||
    !valid(outage.machine, 0, 4) ||
    !valid(outage.start, 0) ||
    !valid(outage.duration, 1, 480)
  )
    throw Error(
      "Check machine, start (0â€“1440) and downtime (1â€“480 minutes).",
    );
}

function place(state, job, machine, context) {
  const { orders, outage, original } = context;
  const step = state.next[job];
  const order = orders[job];
  let start = Math.max(state.free[machine], state.ready[job]);
  let end = start + order.times[step];
  if (
    outage?.machine === machine &&
    start < outage.start + outage.duration &&
    end > outage.start
  ) {
    if (start >= outage.start) start = outage.start + outage.duration;
    end =
      Math.max(start, outage.start + outage.duration) +
      order.times[step] -
      Math.max(0, outage.start - start);
  }
  const next = state.next.slice(),
    ready = state.ready.slice(),
    free = state.free.slice();
  next[job]++;
  ready[job] = free[machine] = end;
  const changed = original && original[job * 3 + step].machine !== machine;
  return {
    next,
    ready,
    free,
    moves: state.moves + Number(!!changed),
    ops: state.ops.concat({ job, step, machine, start, end }),
  };
}

function metrics(state, orders) {
  let penalty = 0,
    late = 0,
    minutes = 0;
  orders.forEach((order, i) => {
    const delay = Math.max(0, state.ready[i] - order.due);
    minutes += delay;
    penalty += delay * order.weight;
    if (delay) late++;
  });
  return {
    penalty,
    late,
    minutes,
    moves: state.moves,
    span: Math.max(...state.ready),
  };
}

function compare(a, b) {
  return (
    a.penalty - b.penalty ||
    a.late - b.late ||
    a.moves - b.moves ||
    a.span - b.span
  );
}

function search(seed, context) {
  const { orders, policy } = context;
  let beam = [seed];
  for (let depth = seed.ops.length; depth < orders.length * 3; depth++) {
    const candidates = new Map();
    for (const state of beam) {
      orders.forEach((order, i) => {
        const step = state.next[i];
        if (step === 3) return;
        for (const machine of stages[step]) {
          if (
            policy === "fixed" &&
            context.original[i * 3 + step].machine !== machine
          )
            continue;
          const plan = place(state, i, machine, context);
          const key = [...plan.next, ...plan.free, ...plan.ready].join(",");
          if (candidates.has(key) && candidates.get(key).moves <= plan.moves)
            continue;
          // Estimate each remaining job's earliest finish, ignoring future contention.
          let risk = 0;
          let misses = 0;
          orders.forEach((job, j) => {
            let t = plan.ready[j];
            for (let k = plan.next[j]; k < 3; k++) {
              const available = Math.min(...stages[k].map((m) => plan.free[m]));
              t = Math.max(t, available) + job.times[k];
            }
            risk += Math.max(0, t - job.due) * job.weight;
            if (t > job.due) misses++;
          });
          plan.rank =
            risk * 100 +
            plan.moves * 2 +
            plan.free.reduce((a, b) => a + b, 0) / 100;
          plan.misses = policy === "deadlines" ? misses : 0;
          candidates.set(key, plan);
        }
      });
    }
    beam = [...candidates.values()]
      .sort((a, b) => a.misses - b.misses || a.rank - b.rank)
      .slice(0, 48);
  }
  return beam
    .map((p) => ({ ops: p.ops, ...metrics(p, orders) }))
    .sort(policy === "deadlines" ? byDeadline : compare)[0];
}

function byDeadline(a, b) {
  return a.late - b.late || compare(a, b);
}

// Each finish time under an extended outage is max(planned finish,
// repair time + longest dependent path). Propagate that path through
// both the job route and the machine queue in chronological order.
function repairSlack(orders, outage, recovery) {
  const route = orders.map(() => -Infinity);
  const queue = machines.map(() => -Infinity);
  const repair = outage.start + outage.duration;
  const margins = orders.map(() => null);
  for (const op of recovery.ops.slice().sort((a, b) => a.start - b.start)) {
    const { job, machine, step, start, end } = op;
    if (end <= outage.start) continue;
    const resumed = machine === outage.machine && start < outage.start;
    const duration = resumed ? end - repair : end - start;
    const path = Math.max(
      route[job],
      queue[machine],
      machine === outage.machine ? 0 : -Infinity,
    );
    route[job] = queue[machine] = path + duration;
    if (step === 2 && Number.isFinite(route[job])) {
      margins[job] = end - repair - route[job];
    }
  }
  return margins;
}

export function exposure({ orders, outage, recovery }, maxOverrun) {
  if (!Number.isInteger(maxOverrun) || maxOverrun < 0 || maxOverrun > 480)
    throw Error("Choose 0–480 extra minutes.");
  const slack = repairSlack(orders, outage, recovery);
  const packing = recovery.ops
    .filter((op) => op.step === 2)
    .sort((a, b) => a.job - b.job);
  const shipments = packing.map(({ job, end }) => {
    const due = orders[job].due;
    const extra =
      slack[job] === null ? 0 : Math.max(0, maxOverrun - slack[job]);
    const delay = Math.max(0, end + extra - due);
    const current = Math.max(0, end - due);
    // For uniformly likely whole-minute overruns, extra lateness runs
    // from 1 to (delay-current) after all downstream slack is consumed.
    const increase = delay - current;
    return {
      job,
      end: end + extra,
      current,
      delay,
      missChance: current > 0 ? 1 : increase / (maxOverrun + 1),
      expectedDelay:
        current + (increase * (increase + 1)) / (2 * (maxOverrun + 1)),
    };
  });
  return {
    shipments,
    expectedLate: shipments.reduce((total, s) => total + s.missChance, 0),
    expectedMinutes: shipments.reduce((total, s) => total + s.expectedDelay, 0),
  };
}

export function solve(orders, outage, policy = "priority") {
  validate(orders, outage, policy);
  return recover(orders, outage, prepare(orders), policy);
}

export function prepare(orders) {
  const seed = {
    next: orders.map(() => 0),
    ready: orders.map(() => 0),
    free: machines.map(() => 0),
    ops: [],
    moves: 0,
  };
  const baseline = search(seed, { orders });
  return { seed, baseline };
}

export function* stressTest(orders, outage, policy = "priority") {
  validate(orders, outage, policy);
  const prepared = prepare(orders);
  const first = Math.min(390, Math.max(1, outage.duration - 45));
  const durations = Array.from({ length: 7 }, (_, i) => first + i * 15);
  if (!durations.includes(outage.duration)) {
    const nearest = Math.round((outage.duration - first) / 15);
    durations[nearest] = outage.duration;
  }
  for (const duration of durations) {
    const { disrupted, recovery } = recover(
      orders,
      { ...outage, duration },
      prepared,
      policy,
    );
    yield {
      duration,
      queued: disrupted.minutes,
      replanned: recovery.minutes,
      late: recovery.late,
      finish: recovery.span,
      moves: recovery.moves,
    };
  }
}

export function recover(orders, outage, { seed, baseline }, policy) {
  const original = [];
  for (const op of baseline.ops) original[op.job * 3 + op.step] = op;
  const context = { orders, outage, original };
  const chronological = baseline.ops.slice().sort((a, b) => a.start - b.start);
  let frozen = seed;
  for (const op of chronological) {
    if (op.start < outage.start)
      frozen = place(frozen, op.job, op.machine, context);
  }
  // Keep the queue order and release times of work already dispatched.
  const resume = {
    ...frozen,
    free: frozen.free.map((t) => Math.max(t, outage.start)),
  };
  let replay = resume;
  for (const op of chronological) {
    if (op.start >= outage.start)
      replay = place(replay, op.job, op.machine, context);
  }
  const disrupted = { ops: replay.ops, ...metrics(replay, orders) };
  const candidate = search(resume, { ...context, policy });
  const recovery =
    policy === "deadlines"
      ? [candidate, disrupted, search(resume, context)].sort(byDeadline)[0]
      : [candidate, disrupted].sort(compare)[0];
  return {
    policy,
    orders,
    outage,
    baseline,
    disrupted,
    recovery,
    repairMargins: repairSlack(orders, outage, recovery).map((slack, i) => {
      const end = recovery.ops.find((op) => op.job === i && op.step === 2).end;
      return slack === null || end > orders[i].due
        ? null
        : slack + orders[i].due - end;
    }),
  };
}
