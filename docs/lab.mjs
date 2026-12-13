import { predict } from "./bearing.mjs";

// The first ten one-minute observations establish the reference vibration.
const firstMinute = 10;
const format = (n) => n.toFixed(1);

export async function setupLab(container) {
  container.innerHTML = '<p role="status">Loading bearing tests…</p>';
  try {
    const response = await fetch("./benchmark.json");
    if (!response.ok) throw Error("Benchmark unavailable");
    renderLab(container, await response.json());
  } catch {
    container.innerHTML =
      '<p role="alert">Bearing tests could not load. Check your connection and try again.</p><button>Retry</button>';
    container.querySelector("button").onclick = () => setupLab(container);
  }
}

function renderLab(container, { folds, summary }) {
  const misses = summary.runs - summary.detected - summary.early;
  container.innerHTML = `
    <section class="panel lab-replay">
      <div class="flex">
        <h2>Time to the test endpoint</h2>
        <label>Held-out XJTU-SY test<select id="labRun"></select></label>
        <span id="labAlert" role="status"></span>
      </div>
      <p>Explore an accelerated bearing test. The model learned from the other ${summary.runs - 1} bearings. The chart caps remaining time at 90 minutes.</p>
      <div class="lab-readout">
        <div>Test minute<b id="labTime"></b></div>
        <div class="lab-forecast">Forecast<b id="labEstimate"></b></div>
        <div class="lab-actual">Actual, capped<b id="labActual"></b></div>
        <div>Vibration ratio<b id="labRatio"></b></div>
      </div>
      <canvas id="labChart" role="img" aria-label="Forecast and observed time remaining by test minute" aria-describedby="labDescribe"></canvas>
      <div class="flex lab-controls">
        <input id="labMinute" type="range" min="${firstMinute}" step="1" aria-label="Test minute" aria-describedby="labDescribe">
        <button id="labJump">First warning</button>
      </div>
      <p id="labDescribe"></p>
    </section>
    <div class="lab-results">
      <section class="panel">
        <h2>Mean absolute error</h2>
        <p>Lower is better. The baseline always predicts the median remaining time from the training observations.</p>
        <table aria-label="Mean absolute error in minutes">
          <thead><tr><th scope="col">Equal weight per</th><th scope="col">Model</th><th scope="col">Baseline</th></tr></thead>
          <tbody>
            <tr><td>Bearing</td><td>${format(summary.mae)} min</td><td>${format(summary.baseline)} min</td></tr>
            <tr><td>Observation</td><td>${format(summary.pooledMae)} min</td><td>${format(summary.pooledBaseline)} min</td></tr>
          </tbody>
        </table>
        <p>The model wins when every bearing counts equally. Longer tests contribute more of the ${summary.observations.toLocaleString("en-US")} observations, where the baseline wins.</p>
      </section>
      <section class="panel">
        <h2>First warnings across ${summary.runs} tests</h2>
        <div class="lab-counts">
          <div><b>${summary.detected}</b>Within 30 min</div>
          <div><b>${summary.early}</b>Too early</div>
          <div><b>${misses}</b>Missed</div>
        </div>
        <p>The warning score estimates the share of similar readings within 30 minutes of the endpoint. Three consecutive scores of 50% or more trigger a warning. Only the first warning counts.</p>
        <p>All tests reached an endpoint. False alarms on continuously healthy equipment remain unmeasured.</p>
      </section>
    </div>
    <footer>These results describe the test rig. Applying them to a production press requires separate validation.
      <a href="https://github.com/WangBiaoXJTU/xjtu-sy-bearing-datasets">XJTU-SY dataset</a> ·
      <a href="https://github.com/bhavjeetsinghh/bearing-early-warning-transfer">Vibration features</a>
    </footer>`;

  const get = (id) => container.querySelector("#" + id);
  const selector = get("labRun");
  const slider = get("labMinute");
  const chart = get("labChart");
  const jump = get("labJump");
  let run, estimates, actual, warningIndex;
  for (const fold of folds) {
    const regime = fold.regime.replace("Hz", " Hz · ").replace("kN", " kN");
    selector.add(
      new Option(
        fold.id.replace("Bearing", "Bearing ").replace("_", ".") +
          " · " +
          regime,
        fold.id,
      ),
    );
  }

  function selectRun() {
    run = folds[selector.selectedIndex];
    const { count, lead, early } = run.metrics;
    estimates = run.signal
      .slice(0, count)
      .map((value) => predict(run.model.time, value));
    actual = estimates.map((_, i) => Math.min(90, count - i));
    warningIndex = lead === null ? null : count - lead;
    const alert = get("labAlert");
    alert.dataset.state = lead === null ? "missed" : early ? "early" : "timely";
    alert.textContent =
      lead === null
        ? "Missed · No warning"
        : (early ? "Early warning" : "Within target") +
          " · " +
          lead +
          " min before endpoint";
    jump.disabled = lead === null;
    slider.max = firstMinute + count - 1;
    setMinute(warningIndex ?? count - 1);
  }

  function setMinute(index) {
    const minute = firstMinute + index;
    slider.value = minute;
    const forecast = format(estimates[index]);
    const score = format(predict(run.model.soon, run.signal[index]) * 100);
    get("labTime").textContent = minute;
    get("labEstimate").textContent = forecast + " min";
    get("labActual").textContent = actual[index] + " min";
    get("labRatio").textContent = run.signal[index].toFixed(2) + "×";
    get("labDescribe").textContent =
      "Warning score " +
      score +
      "% · Test endpoint at minute " +
      (firstMinute + run.metrics.count) +
      " · Mean error for this bearing " +
      format(run.metrics.mae) +
      " min. The vibration ratio compares the past five readings with the first ten.";
    slider.setAttribute(
      "aria-valuetext",
      "Minute " +
        minute +
        ", forecast " +
        forecast +
        " minutes, capped actual " +
        actual[index] +
        " minutes, warning score " +
        score +
        " percent",
    );
    draw();
  }

  const left = 34;
  const right = 18;
  function draw() {
    const width = chart.clientWidth,
      height = chart.clientHeight;
    if (width <= left + right || !height) return;
    const scale = window.devicePixelRatio || 1;
    chart.width = Math.round(width * scale);
    chart.height = Math.round(height * scale);
    const ctx = chart.getContext("2d");
    ctx.scale(scale, scale);
    const end = estimates.length - 1;
    const index = Number(slider.value) - firstMinute;
    const x = (i) => left + ((width - left - right) * i) / end;
    const y = (minutes) => 15 + (height - 46) * (1 - minutes / 90);
    ctx.font = "13px system-ui";
    ctx.textAlign = "right";
    ctx.fillStyle = "#59647a";
    for (const level of [0, 30, 60, 90]) {
      ctx.fillText(level, left - 9, y(level) + 4);
      ctx.fillStyle = "#e1e3ee";
      ctx.fillRect(left, y(level), x(end) - left, 1);
      ctx.fillStyle = "#59647a";
    }
    ctx.textAlign = "center";
    const ticks = width < 470 ? 3 : 6;
    for (let t = 0; t <= ticks; t++) {
      const at = Math.round((t * end) / ticks);
      ctx.fillText(firstMinute + at, x(at), height - 8);
    }
    const purple = "#6047cf",
      teal = "#087e72";
    function series(values, color, dash) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.lineJoin = "round";
      ctx.setLineDash(dash);
      ctx.beginPath();
      values.forEach((value, i) => ctx.lineTo(x(i), y(value)));
      ctx.stroke();
    }
    series(estimates, purple, []);
    series(actual, teal, [6, 4]);
    ctx.setLineDash([]);
    ctx.fillStyle = "#292054";
    ctx.fillRect(x(index) - 0.8, 9, 1.6, y(0) - 9);
    for (const [values, color] of [
      [actual, teal],
      [estimates, purple],
    ]) {
      ctx.beginPath();
      ctx.arc(x(index), y(values[index]), 5, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = "white";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  function seek(event) {
    const fraction =
      (event.clientX - chart.getBoundingClientRect().left - left) /
      (chart.clientWidth - left - right);
    setMinute(
      Math.round(Math.min(1, Math.max(0, fraction)) * (estimates.length - 1)),
    );
  }
  chart.onpointerdown = (event) => {
    chart.setPointerCapture(event.pointerId);
    seek(event);
  };
  chart.onpointermove = (event) => {
    if (chart.hasPointerCapture(event.pointerId)) seek(event);
  };
  selector.onchange = selectRun;
  slider.oninput = () => setMinute(Number(slider.value) - firstMinute);
  jump.onclick = () => setMinute(warningIndex);
  selector.value = "Bearing1_2";
  selectRun();
  new ResizeObserver(draw).observe(chart);
}
