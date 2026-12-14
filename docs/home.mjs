import { machines, policies } from "./solver.mjs";
import { factory } from "./factory.mjs";
const $ = (id) => document.getElementById(id);
const icons = {
  homeTab: "M3 10 12 3l9 7v11h-6v-7H9v7H3Z",
  studioTab: "M3 5h18M3 12h18M3 19h18M8 3v4m8 3v4m-9 3v4",
  dispatchTab:
    "M3 4h11v13H8m-4 0H2M14 8h4l4 5v4h-2m-4 0h-2M8 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0m12 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  healthTab: "M2 12h5l3-8 4 16 3-8h5",
  challengeTab:
    "M7 3h10v6a5 5 0 0 1-10 0ZM7 5H3v2q0 5 5 5m9-7h4v2q0 5-5 5m-4 2v6m-5 1h10",
  helpTab:
    "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2q-2 1-2 3m0 3h.01",
  plans: "M2 6V4h8l2 3h10v13H2V6m0 4h20",
  launch: "M4 12h16m-6-6 6 6-6 6",
  orders: "M3 7l9-5 9 5v10l-9 5-9-5ZM3 7l9 5 9-5m-9 5v10M8 4l9 5",
  time: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2",
  saved: "M3 18 10 11l4 4 7-9m-7 0h7v7",
  finish: "M5 22V3q4-2 8 0t8 0v11q-4 2-8 0t-8 0",
};
function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("glyph");
  const path = document.createElementNS(svg.namespaceURI, "path");
  path.setAttribute("d", icons[name]);
  svg.append(path);
  return svg;
}

const guides = [
  [
    "How do I plan a machine outage?",
    "In Studio, select a machine, start time and downtime in minutes. Choose a recovery goal and select Replan shift. Home shows the last calculated plan.",
    "studio",
    "scenario",
  ],
  [
    "How do I edit orders and priorities?",
    "Open Edit orders in Studio to change customer names, processing times and deadlines. Priority doubles the weight of each minute late under the Priority delay goal.",
    "studio",
    "edit",
  ],
  [
    "What do the three timelines mean?",
    "Original shows the uninterrupted shift. Disrupted keeps the queues during the stop. Recovery replans around it. Select a colored block to highlight one order across machines.",
    "home",
    "schedule",
  ],
  [
    "Can I save, import or export a plan?",
    "Use Scenarios to save locally or import JSON. Export plan downloads the calculated plan, including customer names. Local saves are specific to this browser.",
    "studio",
    "library",
  ],
  [
    "How much extra repair time can I absorb?",
    "Use the repair stress test to explore longer downtime. The repair buffer in Order commitments includes downstream idle time. A zero buffer means one more minute makes the order late.",
    "studio",
    "stress",
  ],
  [
    "Where are the machine queues?",
    "Dispatch lists operations in start order. Filter for changes or machine moves, then select an operation to trace its order in Studio.",
    "dispatch",
    "dispatchFilters",
  ],
  [
    "How do I check vibration readings?",
    "In Maintenance, try a demo signal or import a vibration CSV. The bearing lab lets you explore recorded runs. Estimates are illustrative and depend on the readings.",
    "health",
    "maintenance",
  ],
];
function setupHelp(navigate) {
  const dialog = $("helpCenter"),
    input = $("helpQuery");
  const items = guides.map(([question, answer, page, target]) => {
    const item = document.createElement("details");
    const label = document.createElement("summary");
    label.textContent = question;
    const text = document.createElement("p");
    text.textContent = answer;
    const link = document.createElement("button");
    link.textContent = "Open " + $(page + "Tab").textContent.trim() + " →";
    link.onclick = () => {
      dialog.close();
      navigate(page);
      reveal(target);
    };
    item.append(label, text, link);
    $("answers").append(item);
    return { item, page, link };
  });
  input.oninput = () => {
    const words = input.value.toLowerCase().trim().split(/\s+/);
    for (const { item } of items)
      item.hidden = !words.every((w) =>
        item.textContent.toLowerCase().includes(w),
      );
    $("noHelp").hidden = items.some(({ item }) => !item.hidden);
  };
  $("helpTab").onclick = $("guide").onclick = () => {
    input.value = "";
    input.oninput();
    for (const { item, page, link } of items) {
      item.open = false;
      link.disabled = $(page + "Tab").disabled;
    }
    dialog.showModal();
    input.focus();
  };
  $("closeHelp").onclick = () => dialog.close();
}
function reveal(id) {
  const node = $(id);
  if (node.tabIndex < 0) node.tabIndex = -1;
  node.focus({ preventScroll: true });
  node.scrollIntoView({ block: "center" });
}

export function setupHome(clock, navigate, timeline, trace) {
  for (const name of [
    "homeTab",
    "studioTab",
    "dispatchTab",
    "healthTab",
    "challengeTab",
    "helpTab",
    "plans",
  ])
    $(name).prepend(icon(name));
  $("launch").append(icon("launch"));
  $("factory").innerHTML = factory();
  setupHelp(navigate);
  $("launch").onclick = () => navigate("studio");
  $("plans").onclick = () => {
    navigate("studio");
    $("library").click();
  };
  const graph = document.createElement("div");
  $("preview").append(graph);
  let mode, job, report;
  function display() {
    const { orders, disrupted, baseline } = report;
    const plan = report[mode];
    const gain = disrupted.minutes - plan.minutes;
    const comparisons = [
      ["orders", "Orders", orders.length, machines.length + " machines"],
      [
        "time",
        "On time",
        orders.length - plan.late + " / " + orders.length,
        plan.late + " late",
      ],
      [
        "saved",
        mode === "recovery"
          ? gain < 0
            ? "Extra delay"
            : "Delay saved"
          : "Total delay",
        (mode === "recovery" ? Math.abs(gain) : plan.minutes) + " min",
        mode === "recovery" ? "vs. disrupted" : "Across all orders",
      ],
      [
        "finish",
        "Shift finish",
        clock(plan.span),
        mode === "baseline"
          ? "Without outage"
          : "Original " + clock(baseline.span),
      ],
    ];
    $("figures").replaceChildren();
    for (const [key, label, value, note] of comparisons) {
      const card = document.createElement("div");
      const title = document.createElement("p");
      title.append(icon(key), label);
      const number = document.createElement("b");
      number.textContent = value;
      const detail = document.createElement("span");
      detail.textContent = note;
      card.append(title, number, " ", detail);
      $("figures").append(card);
    }
    for (const button of document.querySelectorAll("[data-preview]"))
      button.setAttribute("aria-pressed", button.dataset.preview === mode);
    timeline(graph, mode, job, (index) => {
      const focused = [...graph.querySelectorAll("button")].indexOf(
        document.activeElement,
      );
      job = index === job ? -1 : index;
      display();
      graph.querySelectorAll("button")[focused]?.focus({ preventScroll: true });
    });
    $("traceOrder").hidden = job < 0;
    $("operationInfo").textContent =
      job < 0
        ? "Select a block to follow an order across machines."
        : orders[job].name +
          " · Due " +
          clock(orders[job].due) +
          " · Ready " +
          clock(plan.ops.find((op) => op.job === job && op.step === 2).end);
  }
  $("traceOrder").onclick = () => {
    navigate("studio");
    trace(mode, job);
    reveal("chart");
  };
  for (const button of document.querySelectorAll("[data-preview]"))
    button.onclick = () => {
      mode = button.dataset.preview;
      display();
    };
  return {
    refresh(data) {
      report = data;
      mode = "recovery";
      job = -1;
      const { outage, policy } = report;
      $("homeSource").textContent = $("source").textContent;
      $("shiftInfo").textContent =
        machines[outage.machine] +
        (outage.planned ? " maintenance" : " outage") +
        " · " +
        clock(outage.start) +
        "–" +
        clock(outage.start + outage.duration) +
        " · " +
        policies[policy];
      display();
    },
  };
}
