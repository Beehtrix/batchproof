import { solve, stressTest } from "./solver.mjs";
import { optionsFor } from "./challenge.mjs";
import { maintenanceWindows } from "./windows.mjs";
onmessage = ({ data }) => {
  try {
    if (data.mode === "maintenance") {
      postMessage(maintenanceWindows(data.orders, data.options, data.policy));
      return;
    }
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
