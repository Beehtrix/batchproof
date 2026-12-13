import { validate, machines, policies } from "./solver.mjs";
const $ = (id) => document.getElementById(id);
const prefix = "batchproof.scenario.";
function append(parent, tag, text) {
  const item = document.createElement(tag);
  item.textContent = text;
  parent.append(item);
  return item;
}
export function inputs(data) {
  validate(data?.orders, data?.outage, data?.policy);
  const { machine, start, duration } = data.outage;
  if (start >= 960 || data.orders.some((o) => o.due >= 960))
    throw Error("The studio accepts same-day times through 23:59.");
  const orders = data.orders.map(({ id, name, times, due, weight }) => ({
    id,
    name,
    times,
    due,
    weight,
  }));
  return {
    orders,
    outage: {
      machine,
      start,
      duration,
      ...(data.outage.planned === true ? { planned: true } : {}),
    },
    policy: data.policy ?? "priority",
  };
}
export function setupLibrary(getReport, load, clock) {
  const dialog = $("vault"),
    feedback = $("feedback"),
    comparison = $("comparison");
  let worker;
  function reset() {
    worker?.terminate();
    comparison.replaceChildren();
    feedback.textContent = "";
  }
  function compare(item) {
    reset();
    feedback.textContent = "Comparing recovery schedules…";
    worker = new Worker("./worker.mjs", { type: "module" });
    worker.onerror = () => {
      feedback.textContent = "Could not calculate this plan.";
    };
    worker.onmessage = ({ data }) => {
      if (data.error) {
        feedback.textContent = data.error;
        return;
      }
      const current = getReport();
      const same =
        JSON.stringify(inputs(current).orders) === JSON.stringify(data.orders);
      feedback.textContent = same
        ? "Same order book · recovery results"
        : "Different order books · totals reflect different workloads";
      const table = append(comparison, "table", "");
      const head = table.createTHead().insertRow();
      for (const name of ["Recovery", "Displayed plan", item.name])
        append(head, "th", name);
      const body = table.createTBody();
      for (const [label, value] of [
        ["Goal", (r) => policies[r.policy]],
        ["Orders", (r) => r.orders.length],
        ["On time", (r) => r.orders.length - r.recovery.late],
        ["Total delay", (r) => r.recovery.minutes + " min"],
        ["Priority-weighted delay", (r) => r.recovery.penalty + " min"],
        ["Reassigned operations", (r) => r.recovery.moves],
        ["Finish", (r) => clock(r.recovery.span)],
      ]) {
        const row = body.insertRow();
        for (const valueText of [label, value(current), value(data)])
          append(row, "td", valueText);
      }
      comparison.scrollIntoView({ block: "nearest" });
    };
    worker.postMessage(inputs(item));
  }
  function open(item) {
    load(inputs(item));
    dialog.close();
  }
  function list() {
    reset();
    const root = $("saved");
    root.replaceChildren();
    try {
      const keys = Object.keys(localStorage).filter((k) =>
        k.startsWith(prefix),
      );
      if (!keys.length) feedback.textContent = "No saved scenarios yet.";
      for (const key of keys) {
        const row = append(root, "div", "");
        row.className = "flex strip";
        const info = append(row, "div", "");
        try {
          const item = JSON.parse(localStorage.getItem(key));
          const { orders, outage } = inputs(item);
          append(info, "b", item.name);
          append(
            info,
            "span",
            machines[outage.machine] +
              " · " +
              clock(outage.start) +
              " · " +
              outage.duration +
              " min · " +
              orders.length +
              " orders",
          );
          append(row, "button", "Compare").onclick = () => compare(item);
          append(row, "button", "Open").onclick = () => open(item);
        } catch {
          append(info, "b", "Unreadable scenario");
        }
        const remove = append(row, "button", "Delete");
        remove.onclick = () => {
          if (remove.textContent === "Delete") {
            remove.textContent = "Confirm delete";
            return;
          }
          try {
            localStorage.removeItem(key);
            list();
          } catch {
            feedback.textContent = "Storage unavailable.";
          }
        };
      }
    } catch {
      feedback.textContent =
        "Browser storage unavailable. You can still import a plan.";
    }
  }
  $("library").onclick = () => {
    $("nickname").value = "";
    list();
    dialog.showModal();
  };
  $("dismiss").onclick = () => dialog.close();
  dialog.onclose = reset;
  $("saveForm").onsubmit = (e) => {
    e.preventDefault();
    try {
      const item = { name: $("nickname").value.trim(), ...inputs(getReport()) };
      localStorage.setItem(prefix + crypto.randomUUID(), JSON.stringify(item));
      $("nickname").value = "";
      list();
      feedback.textContent = "Saved on this device.";
    } catch {
      feedback.textContent =
        "Could not save. Check browser storage or export JSON.";
    }
  };
  $("importPlan").onclick = () => $("file").click();
  $("file").onchange = async () => {
    const file = $("file").files[0];
    $("file").value = "";
    if (!file) return;
    reset();
    try {
      if (file.size > 262144)
        throw Error("Choose a plan smaller than 256 KiB.");
      const data = JSON.parse(await file.text());
      if (dialog.open) open(data);
    } catch (error) {
      feedback.textContent =
        error instanceof SyntaxError
          ? "Choose a valid BatchProof JSON file."
          : error.message;
    }
  };
}
