import { machines } from "./solver.mjs";

export function emptyFeed() {
  return { revision: 0, latest: machines.map(() => null), history: [] };
}
export function ingest(feed, event, now = Date.now()) {
  if (!event || typeof event !== "object")
    throw Error("Expected one machine reading.");
  const { machine, state, observedAt, quality, start, duration } = event;
  if (!Number.isInteger(machine) || !machines[machine])
    throw Error("Machine must be an index from 0 to 4.");
  if (
    !["running", "idle", "down"].includes(state) ||
    !["good", "uncertain", "bad"].includes(quality)
  )
    throw Error("Check state and quality.");
  if (
    !Number.isSafeInteger(observedAt) ||
    observedAt < 0 ||
    observedAt > now + 5000
  )
    throw Error(
      "Use UTC epoch milliseconds within five seconds of the server clock or earlier.",
    );
  const reading = { machine, state, quality, observedAt };
  if (event.vibration !== undefined || event.shiftMinute !== undefined) {
    const { vibration, shiftMinute } = event;
    if (
      !Number.isFinite(vibration) ||
      vibration <= 0 ||
      vibration > 10000 ||
      !Number.isInteger(shiftMinute) ||
      shiftMinute < 0 ||
      shiftMinute > 959
    )
      throw Error(
        "Provide positive vibration RMS (mm/s, up to 10000) and shiftMinute (0–959).",
      );
    Object.assign(reading, { vibration, shiftMinute });
  }
  if (state === "down") {
    if (
      !Number.isInteger(start) ||
      start < 0 ||
      start >= 960 ||
      !Number.isInteger(duration) ||
      duration < 1 ||
      duration > 480
    )
      throw Error(
        "Provide outage start (0–959 shift minutes) and total estimated duration (1–480 minutes).",
      );
    Object.assign(reading, { start, duration });
  }
  const previous = feed.latest[machine];
  if (previous && observedAt < previous.observedAt)
    return { status: "older", feed };
  if (previous && observedAt === previous.observedAt) {
    const same =
      Object.keys(previous).length === Object.keys(reading).length &&
      Object.entries(reading).every(([key, value]) => previous[key] === value);
    return { status: same ? "duplicate" : "conflict", feed };
  }
  const latest = feed.latest.slice();
  latest[machine] = reading;
  // Older gateway snapshots predate per-machine vibration histories.
  const histories = feed.histories?.slice() ?? machines.map(() => []);
  const prior = histories[machine];
  const last = prior.at(-1);
  if (
    quality === "good" &&
    state === "running" &&
    reading.vibration !== undefined
  ) {
    const fresh =
      last &&
      observedAt - last.observedAt <= 120000 &&
      reading.shiftMinute >= last.shiftMinute;
    histories[machine] = [
      ...(fresh ? prior : []),
      {
        observedAt,
        vibration: reading.vibration,
        shiftMinute: reading.shiftMinute,
      },
    ].slice(-90);
  } else {
    histories[machine] = [];
  }
  return {
    status: "accepted",
    feed: {
      revision: feed.revision + 1,
      latest,
      histories,
      history: [reading, ...feed.history].slice(0, 30),
    },
  };
}
export function condition(reading, now = Date.now()) {
  if (!reading) return "unknown";
  if (now - reading.observedAt >= 120000) return "stale";
  if (reading.quality !== "good") return "unverified";
  return reading.state;
}
