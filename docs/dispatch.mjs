import { machines } from "./solver.mjs";
const $ = (id) => document.getElementById(id);

export function instructions({ orders, outage, baseline, recovery }) {
  return recovery.ops
    .map((op) => {
      const before = baseline.ops.find(
        (old) => old.job === op.job && old.step === op.step,
      );
      const moved = op.machine !== before.machine;
      const interrupted =
        op.machine === outage.machine &&
        op.start < outage.start &&
        op.end > outage.start;
      const shifted = before.start !== op.start;
      const order = orders[op.job];
      return { ...op, order, moved, shifted, interrupted, before };
    })
    .sort((a, b) => a.start - b.start);
}

export function setupDispatch(clock, trace) {
  const studio = document.querySelector("main");
  const machine = $("stationFilter"),
    filter = $("changeFilter");
  machines.forEach((name, i) => machine.add(new Option(name, i)));
  const queues = $("queues");
  let report, tasks;
  function navigate(dispatch) {
    studio.hidden = dispatch;
    $("dispatch").hidden = !dispatch;
    $("studioTab").setAttribute("aria-pressed", !dispatch);
    $("dispatchTab").setAttribute("aria-pressed", dispatch);
    window.scrollTo(0, 0);
  }
  $("studioTab").onclick = () => navigate(false);
  $("dispatchTab").onclick = () => navigate(true);
  $("reset").addEventListener("click", () => navigate(false));
  $("print").onclick = () => window.print();
  function render() {
    queues.replaceChildren();
    const { outage } = report;
    const resume = outage.start + outage.duration;
    const shown = tasks.filter((t) => {
      if (machine.value !== "all" && +machine.value !== t.machine) return false;
      if (filter.value === "moves") return t.moved;
      if (filter.value === "changes")
        return t.moved || t.shifted || t.interrupted;
      return true;
    });
    $("summary").textContent =
      shown.length +
      " of " +
      tasks.length +
      " operations · " +
      shown.filter((t) => t.moved).length +
      " machine moves";
    $("shiftDetails").textContent =
      machines[outage.machine] +
      " unavailable " +
      clock(outage.start) +
      "–" +
      clock(resume) +
      " · Shift ends " +
      clock(report.recovery.span);
    machines.forEach((name, i) => {
      const queue = shown.filter((t) => t.machine === i);
      if (!queue.length) return;
      const section = document.createElement("section");
      section.className = "panel";
      const heading = document.createElement("h2");
      heading.className = "strip";
      heading.textContent = name;
      section.append(heading);
      for (const task of queue) {
        const row = document.createElement("div");
        row.className = "task";
        row.innerHTML =
          '<time></time><div><b></b><p></p></div><div class="action"></div><button>Trace</button>';
        row.querySelector("time").textContent =
          clock(task.start) + " – " + clock(task.end);
        row.querySelector("b").textContent = task.order.name;
        row.querySelector("p").textContent =
          task.order.id +
          " · " +
          task.order.times[task.step] +
          " min" +
          (task.order.weight === 2 ? " · Priority" : "");
        const action = row.querySelector(".action");
        if (task.interrupted)
          action.textContent =
            "Pause " + clock(outage.start) + " · Resume " + clock(resume);
        else if (task.moved)
          action.textContent =
            "Move from " +
            machines[task.before.machine] +
            " · Was " +
            clock(task.before.start);
        else if (task.shifted)
          action.textContent = "Rescheduled from " + clock(task.before.start);
        else action.textContent = "As planned";
        if (task.moved || task.interrupted) action.classList.add("changed");
        row.querySelector("button").onclick = () => {
          navigate(false);
          trace(task.job);
        };
        section.append(row);
      }
      queues.append(section);
    });
    if (!shown.length)
      queues.textContent = "No operations match these filters.";
  }
  machine.onchange = filter.onchange = render;
  return (data) => {
    report = data;
    tasks = instructions(data);
    machine.value = filter.value = "all";
    render();
  };
}
