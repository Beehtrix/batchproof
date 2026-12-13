import { existsSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { emptyFeed, ingest } from "./docs/readings.mjs";

export function telemetry(path) {
  let current =
    path && existsSync(path)
      ? JSON.parse(readFileSync(path, "utf8"))
      : emptyFeed();
  const clients = new Set();
  function snapshot() {
    return (
      "id: " +
      current.revision +
      "\ndata: " +
      JSON.stringify({ ...current, serverTime: Date.now() }) +
      "\n\n"
    );
  }
  function send(res, message) {
    if (!res.write(message)) res.destroy();
  }
  function subscribe(res) {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    });
    clients.add(res);
    const timer = setInterval(() => send(res, ": heartbeat\n\n"), 15000);
    res.once("close", () => {
      clearInterval(timer);
      clients.delete(res);
    });
    send(res, snapshot());
  }
  function receive(event, json) {
    let result;
    try {
      result = ingest(current, event);
    } catch (error) {
      return json(422, { error: error.message });
    }
    if (result.status === "accepted") {
      if (path) {
        try {
          writeFileSync(path + ".tmp", JSON.stringify(result.feed), {
            mode: 0o600,
          });
          renameSync(path + ".tmp", path);
        } catch {
          return json(503, {
            error: "Cannot persist reading. Retry after checking storage.",
          });
        }
      }
      current = result.feed;
      const message = snapshot();
      for (const res of clients) send(res, message);
    }
    json(result.status === "conflict" ? 409 : 200, {
      status: result.status,
      revision: current.revision,
    });
  }
  return { subscribe, receive };
}
