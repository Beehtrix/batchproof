import { emptyFeed, ingest, condition } from "./readings.mjs";
import { machines, policies } from "./solver.mjs";
const $ = (id) => document.getElementById(id);
const local = ["127.0.0.1", "localhost"].includes(location.hostname);
const sample = $("sample");
const apply = $("applySignal");
const sensors = machines.map((name) => {
  const card = document.createElement("div");
  card.innerHTML = "<b></b><span></span><small></small>";
  card.firstChild.textContent = name;
  $("sensors").append(card);
  return card;
});

export function setupMonitor(loadPlan, clock, onFeed) {
  let feed = emptyFeed(),
    report,
    stream,
    worker,
    preview,
    signature,
    connected = false,
    demoMode;
  let offset = 0,
    stage = 0,
    timer;
  function now() {
    return Date.now() + offset;
  }
  function history() {
    $("events").replaceChildren();
    for (const r of feed.history) {
      const line = document.createElement("p");
      line.textContent = [
        new Date(r.observedAt).toLocaleTimeString(),
        machines[r.machine],
        r.state,
        r.quality,
      ].join(" · ");
      $("events").append(line);
    }
    if (!feed.history.length) $("events").textContent = "Waiting for readings.";
  }
  function invalidate() {
    worker?.terminate();
    signature = preview = null;
    apply.hidden = true;
  }
  function render() {
    const time = now();
    const states = feed.latest.map((r) => condition(r, time));
    const down = feed.latest.filter((_, i) => states[i] === "down");
    const unreliable = states.filter(
      (s) => s === "stale" || s === "unverified",
    ).length;
    const status = $("signalStatus");
    status.textContent = !connected
      ? "Reconnecting…"
      : down.length
        ? down.length + " down"
        : unreliable
          ? unreliable + " need review"
          : feed.revision
            ? "No confirmed outage"
            : demoMode
              ? "Try a breakdown"
              : "Waiting for readings";
    status.classList.toggle("alert", connected && down.length > 0);
    sensors.forEach((card, i) => {
      const reading = feed.latest[i];
      const state = states[i];
      card.dataset.state = state;
      card.children[1].textContent = state;
      card.lastChild.textContent = reading
        ? Math.max(0, Math.floor((time - reading.observedAt) / 1000)) + "s ago"
        : "No data";
    });
    const title = $("incident"),
      message = $("proposal");
    if (!connected || down.length !== 1 || !report) {
      invalidate();
      title.textContent = !connected
        ? "Stream disconnected"
        : down.length > 1
          ? "Multiple outages"
          : !report
            ? "Updating shift"
            : "No recovery pending";
      message.textContent = !connected
        ? "Waiting for a fresh snapshot."
        : down.length > 1
          ? "The planner supports one outage at a time. Review the affected machines."
          : "Only good readings under two minutes old can trigger a preview.";
      return;
    }
    const { machine, start, duration } = down[0];
    const outage = { machine, start, duration };
    const key = JSON.stringify(outage);
    if (key === signature) return;
    invalidate();
    signature = key;
    title.textContent =
      machines[machine] +
      " down · " +
      clock(start) +
      "–" +
      clock(start + duration);
    message.textContent = "Calculating recovery for the displayed orders…";
    worker = new Worker("./worker.mjs", { type: "module" });
    worker.onerror = () => {
      message.textContent = "Preview failed. Replan the shift to retry.";
    };
    worker.onmessage = ({ data }) => {
      if (
        signature !== key ||
        condition(feed.latest[machine], now()) !== "down"
      )
        return;
      if (data.error) {
        message.textContent = data.error;
        return;
      }
      preview = data;
      const { disrupted, recovery } = data;
      message.textContent =
        policies[data.policy] +
        " · " +
        data.orders.length +
        " orders · Total delay " +
        disrupted.minutes +
        " min with existing queues, " +
        recovery.minutes +
        " min after recovery · " +
        recovery.moves +
        " machine moves";
      apply.hidden =
        data.outage.start === report.outage.start &&
        data.outage.machine === report.outage.machine &&
        data.outage.duration === report.outage.duration;
      if (apply.hidden) message.textContent += " · Already in studio";
    };
    worker.postMessage({
      orders: report.orders,
      policy: report.policy,
      outage,
    });
  }
  apply.onclick = () => {
    const proposed = preview;
    render();
    if (!proposed || preview !== proposed || !connected) return;
    loadPlan(proposed);
    $("studio").scrollIntoView({ block: "start" });
  };
  function changed() {
    onFeed({ feed, connected, demoMode, offset });
    history();
    render();
  }
  function replay() {
    clearTimeout(timer);
    stage = (stage % 3) + 1;
    if (stage === 1) {
      feed = emptyFeed();
      machines.forEach((_, machine) => {
        feed = ingest(feed, {
          machine,
          state: machine < 2 ? "running" : "idle",
          quality: "good",
          observedAt: now() - 1000,
        }).feed;
      });
      sample.textContent = "Trigger breakdown";
      timer = setTimeout(replay, 3000);
    } else {
      const event = {
        machine: 0,
        state: stage === 2 ? "down" : "running",
        observedAt: Math.max(now(), feed.latest[0].observedAt + 1),
        quality: "good",
        start: 30,
        duration: 90,
      };
      feed = ingest(feed, event).feed;
      sample.textContent = stage === 2 ? "Report repair" : "Replay demo";
    }
    changed();
  }
  function selectSource(demo) {
    stream?.close();
    clearTimeout(timer);
    invalidate();
    stage = offset = 0;
    demoMode = demo;
    connected = demo;
    feed = emptyFeed();
    $("signalSource").textContent = demo ? "Demo replay" : "Local gateway";
    $("signalInfo").textContent = demo
      ? "Synthetic readings. Press A stops three seconds after the demo starts."
      : "Latest observations from this computer. Preview assumes the planned shift ran as scheduled until the outage.";
    sample.hidden = !demo;
    sample.textContent = "Start demo";
    $("switchFeed").hidden = !local;
    $("switchFeed").textContent = demo ? "Connect gateway" : "Try demo";
    changed();
    if (demo) return;
    stream = new EventSource("./api/stream");
    stream.onmessage = ({ data }) => {
      feed = JSON.parse(data);
      offset = feed.serverTime - Date.now();
      connected = true;
      changed();
    };
    stream.onerror = () => {
      connected = false;
      changed();
    };
  }
  sample.onclick = replay;
  $("switchFeed").onclick = () => selectSource(!demoMode);
  selectSource(!local);
  setInterval(() => {
    if (feed.revision) render();
  }, 1000);
  return (data) => {
    report = data;
    invalidate();
    render();
  };
}
