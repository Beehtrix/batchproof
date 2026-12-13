import { parentPort, workerData } from "node:worker_threads";
import { solve } from "./docs/solver.mjs";
import { maintenanceWindows } from "./docs/windows.mjs";
const { data, route } = workerData;
try {
  const result =
    route === "/api/maintenance"
      ? maintenanceWindows(data?.orders, data?.options, data?.policy)
      : solve(data?.orders, data?.outage, data?.policy);
  parentPort.postMessage(result);
} catch (error) {
  parentPort.postMessage({ error: error.message });
}
