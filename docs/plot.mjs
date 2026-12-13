// The scrubber changes the inspected reading only. The forecast always
// uses the most recent contiguous observations.
export function trendPlot(clock) {
  const canvas = document.getElementById("trendChart");
  const cursor = document.getElementById("sensorCursor");
  const value = document.getElementById("sensorValue");
  let samples = [],
    limit,
    minutes,
    scale;
  function draw() {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width) return;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const c = canvas.getContext("2d");
    c.scale(ratio, ratio);
    c.font = '13px "Segoe UI",system-ui';
    const left = 54,
      right = width - 22,
      top = 18,
      bottom = height - 32;
    const first = samples[0],
      last = samples.at(-1);
    if (!first) {
      c.fillStyle = "#c6c9ee";
      c.textAlign = "center";
      c.fillText("Waiting for vibration data", width / 2, height / 2);
      return;
    }
    const maximum =
      Math.max(limit || 0, ...samples.map((s) => s.vibration)) * 1.15;
    const span = Math.max(
      1,
      last.observedAt - first.observedAt + (minutes || 0) * 60000,
    );
    const x = (t) => left + ((right - left) * (t - first.observedAt)) / span;
    const y = (v) => bottom - ((bottom - top) * v) / maximum;
    scale = { left, right, span };
    function line(x1, y1, x2, y2, color, dash = []) {
      c.beginPath();
      c.setLineDash(dash);
      c.moveTo(x1, y1);
      c.lineTo(x2, y2);
      c.strokeStyle = color;
      c.stroke();
    }
    c.lineWidth = 1;
    c.fillStyle = "#c6c9ee";
    c.textAlign = "right";
    for (let i = 0; i < 5; i++) {
      const tick = (maximum * i) / 4;
      line(left, y(tick), right, y(tick), "#ffffff1f");
      c.fillText(Number(tick.toPrecision(3)).toString(), left - 8, y(tick) + 4);
    }
    c.textAlign = "left";
    c.fillText(clock(first.shiftMinute), left, bottom + 23);
    c.textAlign = "right";
    c.fillText(clock(last.shiftMinute + (minutes || 0)), right, bottom + 23);
    if (limit) line(left, y(limit), right, y(limit), "#ffbd8e", [6, 4]);
    const path = new Path2D();
    for (const s of samples) path.lineTo(x(s.observedAt), y(s.vibration));
    const area = new Path2D(path);
    area.lineTo(x(last.observedAt), bottom);
    area.lineTo(left, bottom);
    const fill = c.createLinearGradient(0, top, 0, bottom);
    fill.addColorStop(0, "#63ebc96e");
    fill.addColorStop(1, "#63ebc906");
    c.fillStyle = fill;
    c.fill(area);
    c.setLineDash([]);
    c.strokeStyle = "#76f0cd";
    c.lineWidth = 2.5;
    c.stroke(path);
    if (minutes)
      line(
        x(last.observedAt),
        y(last.vibration),
        right,
        y(limit),
        "#b9a8ff",
        [6, 5],
      );
    function dot(sample, radius, color) {
      c.beginPath();
      c.arc(x(sample.observedAt), y(sample.vibration), radius, 0, Math.PI * 2);
      c.fillStyle = color;
      c.fill();
    }
    if (samples.length < 40) for (const s of samples) dot(s, 2.7, "#76f0cd");
    const chosen = samples[Number(cursor.value)];
    c.lineWidth = 1;
    line(
      x(chosen.observedAt),
      top,
      x(chosen.observedAt),
      bottom,
      "#ffffff77",
      [2, 3],
    );
    dot(chosen, 5, "white");
    value.textContent =
      clock(chosen.shiftMinute) + " · " + chosen.vibration.toFixed(3) + " mm/s";
    cursor.setAttribute("aria-valuetext", value.textContent);
  }
  cursor.oninput = draw;
  canvas.onpointerdown = (e) => {
    if (!samples.length || !scale) return;
    const t =
      samples[0].observedAt +
      ((e.offsetX - scale.left) * scale.span) / (scale.right - scale.left);
    let best = 0;
    samples.forEach((s, i) => {
      if (Math.abs(s.observedAt - t) < Math.abs(samples[best].observedAt - t))
        best = i;
    });
    cursor.value = best;
    draw();
  };
  new ResizeObserver(draw).observe(canvas);
  return (series, serviceLimit, eta) => {
    samples = series;
    limit = serviceLimit;
    minutes = eta;
    cursor.disabled = samples.length < 2;
    cursor.max = Math.max(0, samples.length - 1);
    cursor.value = cursor.max;
    value.textContent = "";
    canvas.setAttribute(
      "aria-label",
      samples.length
        ? "Vibration RMS from " +
            samples[0].vibration +
            " to " +
            samples.at(-1).vibration +
            " mm/s. Use Inspect reading for each sample."
        : "No readings",
    );
    draw();
  };
}
