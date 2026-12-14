import { machines, policies } from "./solver.mjs";
import { condition } from "./readings.mjs";
import { assessTrend } from "./trend.mjs";
import { parseHistory, demoHistory } from "./vibration.mjs";
import { trendPlot } from "./plot.mjs";
import { setupLab } from "./lab.mjs";

const $ = (id) => document.getElementById(id);
const asset = $("asset"),
  source = $("inputSource"),
  target = $("vLimit");
const first = $("earliest"),
  last = $("latest"),
  form = $("windowForm");
const summary = $("windowStatus"),
  choices = $("choices");
const local = ["127.0.0.1", "localhost"].includes(location.hostname);
const labels = {
  stable: "No sustained rise",
  rising: "Rising vibration",
  elevated: "Elevated vibration",
  limit: "Limit reached",
  insufficient: "Learning baseline",
  gap: "Sampling gap",
};
const explanations = {
  stable: "The latest readings show no persistent elevation above baseline.",
  rising: "Estimated time to the supplied limit if the recent slope continues.",
  elevated:
    "Vibration is persistently elevated. The current trend cannot support a short projection.",
  limit:
    "Two consecutive readings reached the service limit. Review the machine before scheduling more work.",
  insufficient: "Waiting for 16 comparable running readings.",
  gap: "A gap longer than two minutes restarted the baseline.",
};
export function setupMaintenance({ clock, minutes, getReport, apply }) {
  const plot = trendPlot(clock);
  let gateway,
    worker,
    history,
    fileName,
    labStarted = false,
    currentKey,
    canPlan = false,
    deadline;
  const limits = new Map();
  const alerts = $("conditionAlerts");
  let alertKey = "";
  function updateAlerts() {
    const next = [];
    if (gateway?.connected && !gateway.demoMode) {
      const now = Date.now() + gateway.offset;
      const { latest, histories } = gateway.feed;
      for (const [machine, reading] of latest.entries()) {
        if (
          condition(reading, now) !== "running" ||
          !histories?.[machine]?.length
        )
          continue;
        const threshold = Number(limits.get("live-" + machine));
        const trend = assessTrend(
          histories[machine],
          threshold >= 0.001 && threshold <= 10000 ? threshold : undefined,
        );
        if (!trend.anomaly && trend.status !== "limit") continue;
        const detail =
          trend.minutes > 0
            ? "Projected limit at " + clock(reading.shiftMinute + trend.minutes)
            : labels[trend.status];
        next.push({ machine, detail, vibration: reading.vibration });
      }
    }
    const key = JSON.stringify(next);
    if (key === alertKey) return;
    alertKey = key;
    alerts.replaceChildren();
    for (const item of next) {
      const row = document.createElement("div");
      row.className = "flex panel strip";
      const text = document.createElement("b");
      text.textContent =
        machines[item.machine] +
        " · " +
        item.detail +
        " · " +
        item.vibration.toFixed(3) +
        " mm/s";
      const button = document.createElement("button");
      button.textContent = "Review vibration";
      button.onclick = () => {
        if ($("healthTab").disabled) return;
        source.value = "live";
        asset.value = item.machine;
        changeSource();
        $("healthTab").click();
        switchView(false);
      };
      row.append(text, button);
      alerts.append(row);
    }
  }
  machines.forEach((name, i) => asset.add(new Option(name, i)));
  if (local) source.add(new Option("Local gateway", "live"));
  function demo() {
    return !["live", "csv"].includes(source.value);
  }
  function limitKey() {
    return source.value + "-" + asset.value;
  }
  function cancel() {
    worker?.terminate();
    worker = null;
    summary.textContent = "";
    choices.replaceChildren();
    $("rank").disabled = !canPlan;
  }
  function switchView(lab) {
    cancel();
    if (!$("maintenance").hidden)
      window.history.replaceState(
        null,
        "",
        lab ? "#bearing-lab" : "#maintenance",
      );
    $("health").hidden = lab;
    $("lab").hidden = !lab;
    $("healthView").setAttribute("aria-pressed", !lab);
    $("labView").setAttribute("aria-pressed", lab);
    $("healthSource").textContent = lab
      ? "RESEARCH REPLAY"
      : "CONDITION MONITORING";
    if (lab && !labStarted) {
      labStarted = true;
      setupLab($("lab"));
    }
    if (!lab) refresh(true);
  }
  $("healthView").onclick = () => switchView(false);
  $("labView").onclick = () => switchView(true);
  function readings() {
    if (demo())
      return {
        series: demoHistory(source.value),
        note: "Simulated one-minute readings. The example limit is adjustable.",
      };
    if (source.value === "csv")
      return history
        ? {
            series: history,
            note: fileName + " · Historical replay on this device.",
          }
        : {
            series: [],
            note: "Choose a CSV with shiftMinute,vibration columns. Use 2–90 consecutive operating readings in mm/s.",
          };
    if (!gateway?.connected || gateway.demoMode)
      return {
        series: [],
        note: "Connect to the local gateway in Studio under Machine signals.",
      };
    const machine = +asset.value;
    const now = Date.now() + gateway.offset;
    if (gateway.feed.latest.some((r) => condition(r, now) === "down"))
      return {
        series: [],
        note: "An outage is active. Review Machine signals in Studio before planning another stop.",
      };
    const state = condition(gateway.feed.latest[machine], now);
    if (state !== "running")
      return {
        series: [],
        note:
          machines[machine] +
          " · " +
          state +
          ". Waiting for a fresh, verified running observation.",
      };
    const series = gateway.feed.histories?.[machine] ?? [];
    return {
      series,
      note: series.length
        ? "Local gateway · Enter the service limit for this machine."
        : "Waiting for vibration and shiftMinute fields from this machine.",
    };
  }
  function refresh(force = false) {
    if ($("maintenance").hidden || $("health").hidden) return;
    const { series, note } = readings();
    const report = getReport();
    const key = JSON.stringify([
      limitKey(),
      series.at(-1)?.observedAt,
      note,
      target.value,
    ]);
    if (!force && currentKey === key) return;
    currentKey = key;
    cancel();
    $("dataNote").textContent = note;
    $("book").textContent =
      report.orders.length + " orders · " + policies[report.policy];
    const limit = target.validity.valid ? +target.value : null;
    const latest = series.at(-1);
    const trend = latest ? assessTrend(series, limit ?? undefined) : null;
    const count = trend?.count ?? series.length;
    $("sampleCount").textContent =
      machines[+asset.value] + " · " + count + " readings";
    $("trendStatus").textContent = trend
      ? labels[trend.status]
      : latest
        ? "Set a service limit"
        : "No current signal";
    $("eta").textContent =
      trend?.minutes == null
        ? "No estimate"
        : trend.minutes === 0
          ? "Review now"
          : trend.minutes + " min";
    $("trendReason").textContent = trend
      ? explanations[trend.status] +
        (limit ? "" : " Enter a service limit to plan a stop.")
      : note;
    $("currentRms").textContent = latest
      ? latest.vibration.toFixed(3) + " mm/s"
      : "—";
    $("baseRms").textContent =
      trend?.baseline != null ? trend.baseline.toFixed(3) + " mm/s" : "—";
    $("gradient").textContent =
      trend?.slope != null ? trend.slope.toFixed(3) + " mm/s per min" : "—";
    plot(series.slice(-count), limit, trend?.minutes);
    const now = latest?.shiftMinute ?? 0;
    deadline =
      trend?.minutes == null ? 959 : Math.min(959, now + trend.minutes);
    first.value = first.min = clock(now);
    last.value = clock(Math.min(deadline, now + 180));
    last.min = first.min;
    first.max = last.max = clock(deadline);
    canPlan = Boolean(limit && trend) && trend.status !== "limit";
    $("rank").disabled = !canPlan;
    if (trend?.minutes > 0)
      summary.textContent =
        "Search starts through " +
        clock(deadline) +
        (now + trend.minutes > 959
          ? ", the final start time for this shift."
          : ", the estimated limit time.");
    else if (trend?.minutes === 0)
      summary.textContent =
        "Service limit reached. Automatic window search paused.";
    else if (canPlan)
      summary.textContent =
        "Manual planning range. No reliable time-to-limit estimate.";
  }
  function changeSource() {
    target.value = limits.get(limitKey()) ?? (demo() ? "3.8" : "");
    refresh(true);
  }
  asset.onchange = source.onchange = changeSource;
  target.oninput = () => {
    limits.set(limitKey(), target.value);
    updateAlerts();
    refresh(true);
  };
  $("openFile").onclick = () => $("sensorFile").click();
  $("sensorFile").onchange = async (event) => {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    try {
      if (file.size > 32768) throw Error("Use a CSV below 32 KiB.");
      const parsed = parseHistory(await file.text());
      history = parsed;
      fileName = file.name;
      source.value = "csv";
      for (const name of limits.keys())
        if (name.startsWith("csv-")) limits.delete(name);
      changeSource();
    } catch (error) {
      $("dataNote").textContent =
        "Import failed. " + error.message + " Previous inputs retained.";
    }
  };
  form.oninput = () => {
    if (refreshNeeded()) return;
    cancel();
  };
  function refreshNeeded() {
    const previous = currentKey;
    refresh();
    return previous !== currentKey || !canPlan;
  }
  function showWindows(data, report) {
    if (data.error) {
      summary.textContent = data.error;
      return;
    }
    const { windows, feasibleCount, sampled } = data;
    if (!windows.length) {
      summary.textContent =
        "Every start would interrupt work in progress. Review the time range and existing job commitments.";
      return;
    }
    summary.textContent =
      feasibleCount === 1
        ? "Only one start preserves all work in progress."
        : (sampled
            ? "Compared " + windows.length + " of " + feasibleCount
            : "Compared all " + feasibleCount) +
          " feasible starts. Ranked by " +
          policies[report.policy].toLowerCase() +
          ".";
    for (const [index, window] of windows.entries()) {
      const row = document.createElement("div");
      row.className = "windowRow";
      row.innerHTML =
        "<div><b></b><p></p></div><div><b></b><p>Total delay</p></div><div><b></b><p>Late orders</p></div><div><b></b><p>Machine moves</p></div><button>Apply to studio</button>";
      const fields = row.querySelectorAll("b");
      fields[0].textContent = clock(window.start) + " – " + clock(window.end);
      row.querySelector("p").textContent =
        (index === 0 ? "Top choice · " : "") +
        (window.idle ? "Idle gap" : "Reschedule queue");
      fields[1].textContent = window.minutes + " min";
      fields[2].textContent = window.late + " / " + report.orders.length;
      fields[3].textContent = window.moves;
      const button = row.querySelector("button");
      button.setAttribute(
        "aria-label",
        "Apply to studio at " + clock(window.start),
      );
      button.onclick = () => {
        if (refreshNeeded() || report !== getReport()) return;
        const { machine, start, duration } = window;
        apply({
          orders: report.orders,
          policy: report.policy,
          outage: { machine, start, duration, planned: true },
        });
      };
      choices.append(row);
    }
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    if (refreshNeeded()) return;
    cancel();
    const report = getReport();
    const options = {
      machine: +asset.value,
      duration: +$("serviceDuration").value,
      earliest: minutes(first.value),
      latest: minutes(last.value),
    };
    if (options.earliest > options.latest || options.latest > deadline) {
      summary.textContent =
        "Choose a start range within the displayed planning horizon.";
      return;
    }
    $("rank").disabled = true;
    summary.textContent = "Comparing maintenance starts…";
    const search = new Worker("./worker.mjs", { type: "module" });
    worker = search;
    function finish() {
      worker.terminate();
      worker = null;
      $("rank").disabled = false;
    }
    worker.onerror = () => {
      if (search !== worker) return;
      finish();
      summary.textContent = "Search failed. Retry the comparison.";
    };
    worker.onmessage = ({ data }) => {
      if (search !== worker) return;
      finish();
      if (!refreshNeeded() && report === getReport()) showWindows(data, report);
    };
    worker.postMessage({
      mode: "maintenance",
      orders: report.orders,
      policy: report.policy,
      options,
    });
  };
  setInterval(() => {
    if (local) updateAlerts();
    if (source.value === "live") refresh();
  }, 1000);
  $("reset").addEventListener("click", () => {
    source.value = "rising";
    asset.value = "0";
    limits.clear();
    updateAlerts();
    target.value = "3.8";
    $("serviceDuration").value = "30";
    switchView(false);
  });
  target.value = "3.8";
  return {
    open: () => refresh(true),
    close: cancel,
    feed: (next) => {
      gateway = next;
      updateAlerts();
      if (source.value === "live") refresh();
    },
  };
}
