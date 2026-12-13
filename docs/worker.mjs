import { solve } from "./solver.mjs";
onmessage = ({ data }) => {
  try {
    postMessage(solve(data.orders, data.outage));
  } catch (error) {
    postMessage({ error: error.message });
  }
};
