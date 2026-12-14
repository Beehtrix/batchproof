import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseHistory, demoHistory } from "../docs/vibration.mjs";
import { assessTrend } from "../docs/trend.mjs";

test("sample CSV reproduces the rising example", () => {
  const data = parseHistory(
    readFileSync(
      new URL("../docs/sample-vibration.csv", import.meta.url),
      "utf8",
    ),
  );
  assert.deepEqual(data, demoHistory("rising"));
  assert.equal(assessTrend(data, 3.8).minutes, 20);
  for (const type of ["stable", "spike"])
    assert.equal(assessTrend(demoHistory(type), 3.8).minutes, null);
});
test("CSV validation rejects invalid fields and unordered shift minutes", () => {
  for (const row of [
    "10,1.0",
    "9,1.2",
    "11,-1",
    "960,2",
    "11,Infinity",
    "11,1.4,3",
    "11,0",
  ]) {
    assert.throws(() => parseHistory("shiftMinute,vibration\n10,1.0\n" + row));
  }
  assert.throws(() => parseHistory("minutes,speed\n1,1.0\n2,1.1"));
});
