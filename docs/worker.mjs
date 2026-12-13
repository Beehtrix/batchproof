import { solve, stressTest } from "./solver.mjs";
onmessage = ({ data }) => {
  try {
    if (data.mode === "stress") {
      for (const result of stressTest(data.orders, data.outage))
        postMessage(result);
      return;
    }
    postMessage(solve(data.orders, data.outage));
  } catch (error) {
    postMessage({ error: error.message });
  }
};
