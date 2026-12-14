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
test("CSV row limits accept 2 and 90 rows with LF, CRLF and a final newline", () => {
  const history = (count, eol) =>
    [
      "shiftMinute,vibration",
      ...Array.from(
        { length: count },
        (_, index) => `${10 + index},${(1 + index / 10).toFixed(1)}`,
      ),
    ].join(eol) + eol;

  for (const eol of ["\n", "\r\n"]) {
    for (const count of [2, 90]) {
      const data = parseHistory(history(count, eol));
      assert.equal(data.length, count);
      assert.deepEqual(data[0], {
        shiftMinute: 10,
        vibration: 1,
        observedAt: 10 * 60000,
      });
      assert.deepEqual(data[count - 1], {
        shiftMinute: 9 + count,
        vibration: Number((1 + (count - 1) / 10).toFixed(1)),
        observedAt: (9 + count) * 60000,
      });
    }
  }
});
test("CSV row limits reject 1 and 91 rows", () => {
  const history = (count) =>
    [
      "shiftMinute,vibration",
      ...Array.from({ length: count }, (_, index) => `${index},1.0`),
    ].join("\n");

  assert.throws(() => parseHistory(history(1)), /Supply 2–90 rows/);
  assert.throws(() => parseHistory(history(91)), /Supply 2–90 rows/);
});
