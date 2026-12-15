import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { Worker } from "node:worker_threads";
import { fileURLToPath, pathToFileURL } from "node:url";
import { telemetry } from "./telemetry.mjs";
const standalone =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
const feed = telemetry(
  standalone
    ? fileURLToPath(new URL("./.batchproof-feed.json", import.meta.url))
    : undefined,
);

const files = new Map([
  ["/", "index.html"],
  ...[
    "app.mjs",
    "home.mjs",
    "factory.mjs",
    "home.css",
    "solver.mjs",
    "worker.mjs",
    "style.css",
    "studio.css",
    "playback.mjs",
    "library.mjs",
    "stress.mjs",
    "dispatch.mjs",
    "challenge.mjs",
    "offline.js",
    "readings.mjs",
    "monitor.mjs",
    "windows.mjs",
    "trend.mjs",
    "lab.mjs",
    "lab.css",
    "bearing.mjs",
    "benchmark.json",
    "maintenance.css",
    "maintenance.mjs",
    "vibration.mjs",
    "plot.mjs",
    "sample-vibration.csv",
  ].map((file) => ["/" + file, file]),
]);
const types = {
  html: "text/html",
  css: "text/css",
  mjs: "text/javascript",
  js: "text/javascript",
  json: "application/json",
  csv: "text/csv",
};
let active = 0;

function calculate(data, route) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./compute.mjs", import.meta.url), {
      workerData: { data, route },
    });
    worker.once("message", resolve);
    worker.once("error", reject);
    worker.once("exit", (code) => {
      if (code !== 0) reject(Error("Computation interrupted"));
    });
  });
}

export const server = createServer(async (req, res) => {
  function json(status, data) {
    res.writeHead(status, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify(data));
  }
  if (req.method === "GET" && files.has(req.url)) {
    const file = files.get(req.url);
    try {
      const body = await readFile(new URL("./docs/" + file, import.meta.url));
      res.writeHead(200, {
        "Content-Type": types[file.split(".").pop()] + "; charset=utf-8",
      });
      return res.end(body);
    } catch {
      return json(500, { error: "Asset unavailable" });
    }
  }
  if (req.method === "GET" && req.url === "/health")
    return json(200, { status: "ok" });
  if (req.method === "GET" && req.url === "/api/stream")
    return feed.subscribe(res);
  if (
    req.method !== "POST" ||
    !["/api/plan", "/api/readings", "/api/maintenance"].includes(req.url)
  )
    return json(404, { error: "Unknown route" });
  if (req.headers["content-type"]?.split(";")[0] !== "application/json")
    return json(415, { error: "Send application/json" });
  const chunks = [];
  let size = 0;
  try {
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 65536)
        return json(413, { error: "Maximum body size is 64 KiB" });
      chunks.push(chunk);
    }
  } catch {
    return json(400, { error: "Incomplete request" });
  }
  let data;
  try {
    data = JSON.parse(Buffer.concat(chunks).toString());
  } catch {
    return json(400, { error: "Invalid JSON" });
  }
  if (req.url === "/api/readings") return feed.receive(data, json);
  if (active >= 2) return json(503, { error: "Planner busy. Retry shortly." });
  active++;
  try {
    const result = await calculate(data, req.url);
    json(result.error ? 422 : 200, result);
  } catch {
    json(500, { error: "Planner unavailable" });
  } finally {
    active--;
  }
});
if (standalone) {
  server.listen(8787, "127.0.0.1", () =>
    console.log("BatchProof at http://127.0.0.1:8787"),
  );
}
