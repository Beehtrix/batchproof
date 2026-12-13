import { parentPort, workerData } from "node:worker_threads";
import { solve } from "./docs/solver.mjs";
try {
  parentPort.postMessage(
    solve(workerData?.orders, workerData?.outage, workerData?.policy),
  );
} catch (error) {
  parentPort.postMessage({ error: error.message });
}
