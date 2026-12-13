import { solve, stressTest } from "./solver.mjs";
import { optionsFor } from "./challenge.mjs";
onmessage = ({ data }) => {
  try {
    if (data.mode === "challenge") {
      postMessage(optionsFor(data.round));
      return;
    }
    if (data.mode === "stress") {
      for (const result of stressTest(data.orders, data.outage, data.policy))
        postMessage(result);
      return;
    }
    postMessage(solve(data.orders, data.outage, data.policy));
  } catch (error) {
    postMessage({ error: error.message });
  }
};
