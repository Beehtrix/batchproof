import { test } from "node:test";
import assert from "node:assert/strict";
import { server } from "../server.mjs";
import { demo, solve } from "../docs/solver.mjs";

test("HTTP replay matches browser engine and rejects invalid requests", async (t) => {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const base = "http://127.0.0.1:" + server.address().port;
  const post = (body) =>
    fetch(base + "/api/plan", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
    });
  const expected = solve(demo, { machine: 0, start: 30, duration: 120 });
  const response = await post(JSON.stringify(expected));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), expected);
  const windowResponse = await fetch(base + "/api/maintenance", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      orders: demo,
      options: { machine: 0, duration: 20, earliest: 0, latest: 10 },
    }),
  });
  assert.equal(windowResponse.status, 200);
  assert.equal((await windowResponse.json()).windows[0].start, 0);
  assert.equal((await post("{")).status, 400);
  assert.equal((await post("{}")).status, 422);
  assert.equal((await post("x".repeat(66000))).status, 413);
  assert.equal((await fetch(base + "/server.mjs")).status, 404);
  assert.equal((await fetch(base + "/")).status, 200);
});
