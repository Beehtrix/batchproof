import { machines, demo, policies, exposure } from "./solver.mjs";
import { playback } from "./playback.mjs";
import { setupLibrary } from "./library.mjs";
import { setupStress } from "./stress.mjs";
import { setupDispatch } from "./dispatch.mjs";
import { setupChallenge } from "./challenge.mjs";
import { setupMonitor } from "./monitor.mjs";
import { setupMaintenance } from "./maintenance.mjs";
import { setupHome } from "./home.mjs";
setupChallenge();
if ("serviceWorker" in navigator) {
  navigator.serviceWorker
    .register("./offline.js")
    .then(async () => {
      await navigator.serviceWorker.ready;
      const update = () => {
        document.getElementById("connection").hidden = navigator.onLine;
      };
      update();
      window.addEventListener("online", update);
      window.addEventListener("offline", update);
    })
    .catch(() => {
      document
        .querySelector("footer")
        .append(" Offline access unavailable in this browser.");
    });
}
const $ = (id) => document.getElementById(id);
const modal = document.querySelector("dialog");
const colors = [
  "#bce8de",
  "#c5dbff",
  "#e4d6ff",
  "#ffdcad",
  "#ffcbd8",
  "#bce6f4",
  "#d8e7ac",
  "#d8ddeb",
];
const clock = (m) => {
  const t = 480 + m;
  return (
    [Math.floor(t / 60) % 24, t % 60]
      .map((n) => String(n).padStart(2, "0"))
      .join(":") + (t >= 1440 ? " +" + Math.floor(t / 1440) + "d" : "")
  );
};
const minutes = (s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3)) - 480;
const el = (tag, parent, text) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  parent.append(node);
  return node;
};
let report,
  view = "recovery",
  selected = -1,
  worker,
  sequence = 112;
let pendingLink = Boolean(location.hash);
machines.forEach((name, i) => $("machine").add(new Option(name, i)));
for (const [key, name] of Object.entries(policies))
  $("policy").add(new Option(name, key));
const refreshDispatch = setupDispatch(clock, (job) => {
  selected = job;
  view = "recovery";
  draw();
  $("chart").scrollIntoView({ block: "center" });
});
const resetStress = setupStress(
  () => report,
  clock,
  (duration) => {
    $("duration").value = duration;
    $("policy").value = report.policy;
    $("machine").value = report.outage.machine;
    $("start").value = clock(report.outage.start);
    run(report.orders);
  },
);
function run(orders, planned = false) {
  if (!$("scenario").reportValidity()) return;
  updateMonitor(null);
  resetStress();
  $("dispatchTab").disabled = true;
  $("plans").disabled = true;
  $("healthTab").disabled = true;
  const outage = {
    machine: +$("machine").value,
    start: minutes($("start").value),
    duration: +$("duration").value,
  };
  if (planned) outage.planned = true;
  worker?.terminate();
  worker = new Worker("./worker.mjs", { type: "module" });
  $("message").textContent = "Calculating schedules…";
  $("library").disabled = $("export").disabled = $("edit").disabled = true;
  for (const control of $("scenario").elements) control.disabled = true;
  function finish(message) {
    $("boot").hidden = true;
    $("homeTab").disabled = !report;
    if (message && !$("home").hidden) navigate("studio");
    updateMonitor(report);
    $("testShift").disabled = !report;
    $("dispatchTab").disabled = !report;
    $("plans").disabled = !report;
    $("healthTab").disabled = !report;
    for (const control of $("scenario").elements) control.disabled = false;
    $("message").textContent = message;
    $("library").disabled = $("export").disabled = $("edit").disabled = !report;
  }
  worker.onerror = () => finish("Could not load the planner. Reload to retry.");
  worker.onmessage = ({ data }) => {
    if (data.error) return finish(data.error);
    report = data;
    $("stopKind").textContent = report.outage.planned
      ? "Planned maintenance"
      : "Machine outage";
    refreshDispatch(data);
    finish("");
    view = "recovery";
    selected = -1;
    $("source").textContent =
      JSON.stringify(orders) === JSON.stringify(demo)
        ? "DEMO SHOP / SHIFT 01"
        : "CUSTOM ORDERS / SHIFT 01";
    render();
    home.refresh(data);
    if (pendingLink) openLink();
  };
  worker.postMessage({ orders, outage, policy: $("policy").value });
}
function choose(i) {
  selected = selected === i ? -1 : i;
  draw();
}
function timeline(chart, view, selected, onSelect) {
  const { orders, outage } = report, plan = report[view];
  const extent = Math.max(
    report.disrupted.span,
    report.recovery.span,
    report.baseline.span,
    outage.start + outage.duration,
  );
  const tick = Math.ceil(extent / 600) * 60;
  const horizon = Math.ceil(extent / tick) * tick;
  const pct = (n) => (100 * n) / horizon + "%";
  chart.replaceChildren();
  chart.style.setProperty("--tick", pct(tick));
  function lane(name) {
    const row = el("div", chart);
    row.className = "lane";
    el("span", row, name);
    const track = el("div", row);
    track.className = "track";
    return track;
  }
  const axis = lane("Machine");
  axis.classList.add("axis");
  for (let t = 0; t < horizon; t += tick)
    el("span", axis, clock(t)).style.left = pct(t);
  const tracks = machines.map(lane);
  function block(m, start, end, job) {
    const width = (100 * (end - start)) / horizon;
    const down = job === undefined;
    const label = down ? "Offline" : orders[job].id;
    const node = el(
      down ? "div" : "button",
      tracks[m],
      width > 8 ? label : width > 4 && !down ? label.slice(-3) : "",
    );
    node.className = down ? "down" : "job";
    node.style.left = pct(start);
    node.style.width = "calc(" + pct(end - start) + " - 1px)";
    node.title =
      (down ? label : orders[job].name) +
      " · " +
      machines[m] +
      " · " +
      clock(start) +
      " – " +
      clock(end);
    node.setAttribute("aria-label", node.title);
    if (!down) {
      node.style.background = colors[job % colors.length];
      if (selected !== -1)
        node.classList.add(selected === job ? "selected" : "muted");
      node.onclick = () => onSelect(job);
    }
  }
  const until = outage.start + outage.duration;
  if (view !== "baseline") block(outage.machine, outage.start, until);
  for (const { machine, start, end, job } of plan.ops) {
    if (
      view !== "baseline" &&
      machine === outage.machine &&
      start < outage.start &&
      end > outage.start
    ) {
      block(machine, start, outage.start, job);
      block(machine, until, end, job);
    } else block(machine, start, end, job);
  }
  return horizon;
}
function draw() {
  const { orders, outage } = report, plan = report[view];
  document
    .querySelectorAll("[data-plan]")
    .forEach((b) => b.setAttribute("aria-pressed", b.dataset.plan === view));
  const horizon = timeline($("chart"), view, selected, choose);
  $("hint").textContent =
    selected < 0
      ? "Select a job to see its route"
      : orders[selected].name +
        " · " +
        plan.ops
          .filter((o) => o.job === selected)
          .map(
            (o) =>
              machines[o.machine] + " " + clock(o.start) + "–" + clock(o.end),
          )
          .join(" / ");
  $("clear").hidden = selected < 0;
  $("watch").textContent = document.querySelector(
    "[data-plan][aria-pressed=true]",
  ).textContent;
  playback({
    orders,
    plan,
    outage: view === "baseline" ? null : outage,
    clock,
    colors,
    horizon,
    choose,
  });
}
function showExposure() {
  const minutes = Number($("overrun").value);
  const { shipments, expectedLate, expectedMinutes } = exposure(
    report,
    minutes,
  );
  const latest = report.outage.start + report.outage.duration + minutes;
  $("extra").textContent =
    "Up to " + minutes + " min · Restart by " + clock(latest);
  $("forecast").replaceChildren();
  for (const [label, value] of [
    ["Expected late orders", expectedLate.toFixed(1)],
    ["Expected total delay", expectedMinutes.toFixed(1) + " min"],
    [
      "Late at maximum",
      shipments.filter((s) => s.delay).length + " / " + shipments.length,
    ],
  ]) {
    const item = el("div", $("forecast"));
    el("p", item, label);
    el("b", item, value);
  }
  const affected = $("affected");
  affected.replaceChildren();
  for (const item of shipments.filter((s) => s.delay > s.current)) {
    const row = el("div", affected);
    const name = el("b", row, report.orders[item.job].name);
    const bar = el("progress", row);
    bar.value = item.missChance;
    bar.setAttribute("aria-label", name.textContent + " deadline risk");
    el(
      "span",
      row,
      (100 * item.missChance).toFixed(1) +
        "% · Up to " +
        item.delay +
        " min late",
    );
  }
  if (!affected.children.length)
    el("p", affected, "No additional delay within this range.");
}
$("overrun").oninput = showExposure;
function render() {
  $("overrun").disabled = false;
  showExposure();
  const { orders, recovery: r, disrupted: d } = report;
  $("stats").replaceChildren();
  for (const [title, value, note] of [
    ["Delay saved", d.minutes - r.minutes + " min", "Across all orders"],
    [
      "On time",
      orders.length - r.late + " / " + orders.length,
      orders.length - d.late + " with original queues",
    ],
    ["Shift finish", clock(r.span), "Queue replay ends " + clock(d.span)],
    ["Reassignments", r.moves, "Operations changing machine"],
  ]) {
    const card = el("article", $("stats"));
    el("p", card, title);
    el("b", card, value);
    el("p", card, note);
  }
  draw();
  $("rows").replaceChildren();
  const buffers = report.repairMargins.filter(Number.isFinite);
  const limit = Math.min(...buffers);
  const exposed = orders
    .filter((o, i) => report.repairMargins[i] === limit)
    .map((o) => o.name);
  $("risk").textContent = exposed.length
    ? "With recovery queues fixed, " +
      exposed.join(", ") +
      " will miss the deadline if repairs finish after " +
      clock(report.outage.start + report.outage.duration + limit) +
      ". Repair buffer includes idle time downstream."
    : "No additional deadlines depend on repair time with the recovery queues fixed.";
  $("count").textContent =
    orders.length + " orders · " + r.late + " late after recovery";
  orders.forEach((o, i) => {
    const end = (plan) => plan.ops.find((p) => p.job === i && p.step === 2).end;
    const late = (plan) => Math.max(0, end(plan) - o.due);
    const row = el("tr", $("rows"));
    const button = el("button", el("td", row), o.id);
    button.style.background = colors[i % colors.length];
    button.onclick = () => choose(i);
    const nameCell = el("td", row, o.name);
    if (o.weight === 2) {
      const star = el("span", nameCell, " ★");
      star.setAttribute("aria-hidden", "true");
      const sr = el("span", nameCell, " Priority");
      sr.className = "sr-only";
    }
    for (const value of [
      clock(o.due),
      clock(end(d)),
      clock(end(r)),
      late(d) - late(r) + " min",
    ])
      el("td", row, value);
    el(
      "mark",
      el("td", row),
      late(r) ? late(r) + " min late" : "On time",
    ).className = late(r) ? "late" : "";
    const buffer = report.repairMargins[i];
    el(
      "td",
      row,
      late(r) ? "—" : buffer === null ? "Independent" : buffer + " min",
    );
  });
}
$("tabs").onclick = (e) => {
  if (report && e.target.dataset.plan) {
    view = e.target.dataset.plan;
    draw();
  }
};
$("clear").onclick = () => choose(-1);
$("scenario").onsubmit = (e) => {
  e.preventDefault();
  const previous = report?.outage;
  run(
    report?.orders ?? demo,
    previous?.planned &&
      previous.machine === +$("machine").value &&
      previous.start === minutes($("start").value),
  );
};
$("scenario").oninput = () => {
  $("message").textContent =
    "Outage changed. Replan to update the displayed results.";
};
$("reset").onclick = () => {
  navigate("studio");
  $("scenario").reset();
  run(demo);
};
$("export").onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }),
  );
  a.download = "batchproof-plan.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
function limits() {
  const rows = $("editor").rows;
  $("add").disabled = rows.length >= 20;
  for (const row of rows)
    row.querySelector("button").disabled = rows.length === 1;
}
function editRow(order) {
  const row = el("tr", $("editor"));
  row.dataset.id = order.id;
  function field(type, value, label) {
    const input = el("input", el("td", row));
    input.type = type;
    input.value = value;
    input.required = type !== "checkbox";
    input.setAttribute("aria-label", label + " " + order.id);
    return input;
  }
  const name = field("text", order.name, "Customer");
  name.maxLength = 60;
  name.pattern = ".*\\S.*";
  order.times.forEach((n, i) => {
    const f = field("number", n, ["Print", "Finish", "Pack"][i]);
    f.min = 1;
    f.max = 480;
  });
  field("time", clock(order.due), "Due").min = "08:01";
  field("checkbox", "priority", "Priority").checked = order.weight === 2;
  const remove = el("button", el("td", row), "Remove");
  remove.type = "button";
  remove.onclick = () => {
    row.remove();
    limits();
  };
  limits();
}
$("add").onclick = () => {
  const ids = new Set(Array.from($("editor").rows, (row) => row.dataset.id));
  while (ids.has("BP-" + sequence)) sequence++;
  editRow({
    id: "BP-" + sequence++,
    name: "",
    times: [40, 30, 15],
    due: 300,
    weight: 1,
  });
};
$("edit").onclick = () => {
  if (!$("scenario").reportValidity()) return;
  $("editor").replaceChildren();
  report.orders.forEach(editRow);
  modal.showModal();
};
$("cancel").onclick = () => modal.close();
$("orders").onsubmit = (e) => {
  e.preventDefault();
  const orders = Array.from($("editor").rows, (row) => {
    const [name, a, b, c, due, priority] = row.querySelectorAll("input");
    return {
      id: row.dataset.id,
      name: name.value.trim(),
      times: [+a.value, +b.value, +c.value],
      due: minutes(due.value),
      weight: priority.checked ? 2 : 1,
    };
  });
  modal.close();
  run(orders);
};
$("edit").disabled = $("export").disabled = true;
function loadPlan({ orders, outage, policy }) {
  $("policy").value = policy;
  $("machine").value = outage.machine;
  $("duration").value = outage.duration;
  $("start").value = clock(outage.start);
  run(orders, outage.planned === true);
}
setupLibrary(() => report, loadPlan, clock);
const maintenance = setupMaintenance({
  clock,
  minutes,
  getReport: () => report,
  apply: (plan) => {
    navigate("studio");
    loadPlan(plan);
  },
});
function navigate(page) {
  $("home").hidden = page !== "home";
  document.querySelector("main").hidden = page !== "studio";
  $("dispatch").hidden = page !== "dispatch";
  $("maintenance").hidden = page !== "health";
  for (const name of ["home", "studio", "dispatch", "health"])
    $(name + "Tab").setAttribute("aria-pressed", page === name);
  if (page === "health") maintenance.open();
  else maintenance.close();
  if (
    page !== "health" &&
    ["#maintenance", "#bearing-lab"].includes(location.hash)
  )
    history.replaceState(null, "", location.pathname + location.search);
  window.scrollTo({ top: 0, behavior: "instant" });
}
function openLink() {
  pendingLink = $("healthTab").disabled;
  if (pendingLink) return;
  if (["#maintenance", "#bearing-lab"].includes(location.hash)) {
    const lab = location.hash === "#bearing-lab";
    $("healthTab").click();
    $(lab ? "labView" : "healthView").click();
  }
}
window.addEventListener("hashchange", openLink);
for (const name of ["home", "studio", "dispatch", "health"])
  $(name + "Tab").onclick = () => navigate(name);
const updateMonitor = setupMonitor(loadPlan, clock, maintenance.feed);
const home = setupHome(clock, navigate, timeline, (mode, job) => {
  view = mode;
  selected = job;
  draw();
});
run(demo);
