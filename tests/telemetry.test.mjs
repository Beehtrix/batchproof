import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { server } from "../server.mjs";

test("vibration history is isolated by machine and reset after gaps or unreliable readings", () => {
  let feed = emptyFeed();
  const observedAt = Date.now() - 7200000;
  const reading = {
    machine: 1,
    state: "running",
    quality: "good",
    observedAt,
    vibration: 1.3,
    shiftMinute: 3,
  };
  assert.throws(() => ingest(feed, { ...reading, vibration: -1 }));
  assert.throws(() => ingest(feed, { ...reading, shiftMinute: null }));
  for (let i = 0; i < 93; i++) {
    feed = ingest(feed, {
      ...reading,
      observedAt: observedAt + i * 60000,
      shiftMinute: i + 3,
    }).feed;
  }
  assert.equal(feed.histories[1].length, 90);
  assert.equal(feed.histories[0].length, 0);
  const last = feed.latest[1];
  const { vibration: _vibration, shiftMinute: _shiftMinute, ...unmeasured } = last;
  assert.equal(ingest(feed, unmeasured).status, "conflict");
  assert.equal(
    ingest(feed, { ...last, observedAt: last.observedAt + 1, quality: "bad" })
      .feed.histories[1].length,
    0,
  );
  assert.equal(
    ingest(feed, { ...last, observedAt: last.observedAt + 121000 }).feed
      .histories[1].length,
    1,
  );
});
import { telemetry } from "../telemetry.mjs";
import { condition, emptyFeed, ingest } from "../docs/readings.mjs";

const event = {
  machine: 0,
  observedAt: Date.now() - 1000,
  state: "down",
  start: 30,
  duration: 90,
  quality: "good",
};
test("out-of-order and unreliable readings cannot trigger a new outage", () => {
  const { feed } = ingest(emptyFeed(), event);
  assert.equal(ingest(feed, event).status, "duplicate");
  assert.equal(ingest(feed, { ...event, duration: 80 }).status, "conflict");
  assert.equal(
    ingest(feed, { ...event, observedAt: event.observedAt - 1 }).status,
    "older",
  );
  assert.equal(condition(event, event.observedAt + 120000), "stale");
  assert.equal(
    condition({ ...event, quality: "bad" }, event.observedAt),
    "unverified",
  );
  assert.throws(() =>
    ingest(feed, { ...event, observedAt: Date.now() + 60000 }),
  );
  assert.throws(() => ingest(feed, { ...event, duration: 0 }));
  let latest = feed;
  for (let i = 1; i < 40; i++)
    latest = ingest(latest, {
      ...event,
      observedAt: event.observedAt + i,
    }).feed;
  assert.equal(latest.history.length, 30);
  assert.equal(latest.revision, 40);
});
test("restart restores the last committed revision", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "batchproof-"));
  t.after(() => rmSync(dir, { recursive: true }));
  const file = join(dir, "feed.json");
  telemetry(file).receive(event, (code) => assert.equal(code, 200));
  telemetry(file).receive(event, (code, result) =>
    assert.deepEqual(result, { status: "duplicate", revision: 1 }),
  );
});
test(
  "live subscriber and reconnect receive consistent machine state",
  { timeout: 5000 },
  async (t) => {
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    t.after(() => {
      server.close();
      server.closeAllConnections();
    });
    const url = "http://127.0.0.1:" + server.address().port;
    async function subscribe() {
      const result = await fetch(url + "/api/stream");
      const reader = result.body.getReader();
      t.after(() => reader.cancel());
      return async () => {
        let chunk = "";
        while (!chunk.includes("\n\n"))
          chunk += new TextDecoder().decode((await reader.read()).value);
        return JSON.parse(chunk.split("data: ")[1]);
      };
    }
    const read = await subscribe();
    assert.equal((await read()).revision, 0);
    const post = (body) =>
      fetch(url + "/api/readings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    assert.equal((await post({})).status, 422);
    assert.equal((await post(event)).status, 200);
    assert.deepEqual((await read()).latest[0], event);
    assert.equal((await post({ ...event, duration: 55 })).status, 409);
    const reconnect = await subscribe();
    assert.equal((await reconnect()).revision, 1);
    const next = {
      ...event,
      state: "running",
      observedAt: event.observedAt + 1,
    };
    await post(next);
    assert.equal((await read()).latest[0].state, "running");
  },
);
