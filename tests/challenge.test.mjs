import { test } from "node:test";
import assert from "node:assert/strict";
import { optionsFor } from "../docs/challenge.mjs";
test("the three training scenarios reward distinct scheduling decisions", () => {
  const winners = [0, 1, 2].map(
    (i) => optionsFor(i).sort((a, b) => a.cost - b.cost)[0].name,
  );
  assert.equal(new Set(winners).size, 3);
});
