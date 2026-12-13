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
    const same = Object.entries(reading).every(
      ([key, value]) => previous[key] === value,
    );
    return { status: same ? "duplicate" : "conflict", feed };
  }
  const latest = feed.latest.slice();
  latest[machine] = reading;
  return {
    status: "accepted",
    feed: {
      revision: feed.revision + 1,
      latest,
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
