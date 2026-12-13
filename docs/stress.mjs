import { machines } from "./solver.mjs";
const $ = (id) => document.getElementById(id);
export function setupStress(getReport, clock, apply) {
  let worker;
  const toggle = $("testShift");
  function close() {
    worker?.terminate();
    $("results").hidden = true;
    $("bars").replaceChildren();
    toggle.textContent = "Run stress test";
    toggle.setAttribute("aria-expanded", "false");
  }
  toggle.onclick = () => {
    if (!$("results").hidden) return close();
    const { orders, outage, policy } = getReport();
    const results = [];
    $("results").hidden = false;
    toggle.textContent = "Close test";
    toggle.setAttribute("aria-expanded", "true");
    $("progress").textContent = "Testing displayed plan…";
    $("outcome").hidden = true;
    worker = new Worker("./worker.mjs", { type: "module" });
    worker.onerror = () => {
      $("progress").textContent = "Test interrupted. Close and retry.";
    };
    worker.onmessage = ({ data }) => {
      if (data.error) {
        $("progress").textContent = data.error;
        return;
      }
      results.push(data);
      $("progress").textContent =
        "Calculated " + results.length + " of 7 estimates";
      if (results.length !== 7) return;
      worker.terminate();
      $("progress").textContent =
        machines[outage.machine] +
        " at " +
        clock(outage.start) +
        " · Total minutes late with original queues (gray) and recovery (purple). Select a row to inspect.";
      const max = Math.max(
        1,
        ...results.flatMap((r) => [r.queued, r.replanned]),
      );
      for (const result of results) {
        const row = document.createElement("button");
        row.className = "estimate";
        row.innerHTML =
          '<b></b><span class="meter"><span></span><span></span></span><span></span>';
        row.firstChild.textContent =
          result.duration +
          " min" +
          (result.duration === outage.duration ? " •" : "");
        const [queue, recovery] = row.querySelector(".meter").children;
        queue.style.width = (100 * result.queued) / max + "%";
        recovery.style.width = (100 * result.replanned) / max + "%";
        row.lastChild.textContent = result.queued + " / " + result.replanned;
        row.setAttribute(
          "aria-label",
          result.duration +
            " minutes down, " +
            result.queued +
            " minutes late with original queues, " +
            result.replanned +
            " minutes late after recovery",
        );
        row.onclick = () => {
          for (const button of $("bars").children)
            button.setAttribute("aria-pressed", button === row);
          $("impact").textContent =
            "Restart " +
            clock(outage.start + result.duration) +
            " · " +
            result.late +
            " late orders · " +
            result.moves +
            " moves · Finish " +
            clock(result.finish);
          $("applyDuration").disabled = result.duration === outage.duration;
          $("applyDuration").onclick = () => apply(result.duration);
        };
        row.setAttribute("aria-pressed", "false");
        $("bars").append(row);
      }
      $("outcome").hidden = false;
      $("bars").children[
        results.findIndex((r) => r.duration === outage.duration)
      ].click();
    };
    worker.postMessage({ mode: "stress", orders, outage, policy });
  };
  return () => {
    close();
    toggle.disabled = true;
  };
}
