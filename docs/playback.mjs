import { machines } from "./solver.mjs";
const byId = (id) => document.getElementById(id);
const slider = byId("scrub");
const play = byId("play");
const floor = byId("floor");
const stations = machines.map((name) => {
  const button = document.createElement("button");
  button.className = "station";
  button.innerHTML =
    '<span class="plant"><span class="lamp"></span><span class="case"><span class="screen"></span><span class="vent"></span></span><span class="belt"><span class="parcel"></span></span></span><b></b><span class="activity"></span>';
  button.querySelector("b").textContent = name;
  floor.append(button);
  return button;
});
let frame,
  position = 0,
  last = 0,
  current;
function pause() {
  cancelAnimationFrame(frame);
  frame = null;
  play.textContent = "Play shift";
  play.setAttribute("aria-pressed", "false");
  floor.classList.remove("playing");
}
byId("dispatchTab").addEventListener("click", pause);
byId("homeTab").addEventListener("click", pause);
byId("healthTab").addEventListener("click", pause);
byId("challengeTab").addEventListener("click", pause);
function paint() {
  const { plan, outage, orders, clock, colors } = current;
  const time = Math.floor(position);
  slider.value = time;
  byId("time").textContent = clock(time);
  slider.setAttribute("aria-valuetext", clock(time));
  const done = plan.ops.filter((op) => op.step === 2 && op.end <= time).length;
  byId("done").textContent = done + " / " + orders.length + " packed";
  byId("chart").style.setProperty(
    "--cursor",
    (100 * position) / current.horizon + "%",
  );
  stations.forEach((station, i) => {
    const stopped =
      outage?.machine === i &&
      time >= outage.start &&
      time < outage.start + outage.duration;
    const op = plan.ops.find(
      (o) => o.machine === i && o.start <= time && time < o.end,
    );
    const label = stopped ? "Offline" : op ? orders[op.job].id : "Idle";
    const status = station.querySelector(".activity");
    if (status.textContent !== label) status.textContent = label;
    station.classList.toggle("running", !!op && !stopped);
    station.classList.toggle("offline", stopped);
    station.style.setProperty(
      "--package",
      op ? colors[op.job % colors.length] : "transparent",
    );
    station.title = stopped
      ? "Outage until " + clock(outage.start + outage.duration)
      : op
        ? orders[op.job].name + " · trace order"
        : "Jump to next operation";
  });
}
function tick(now) {
  position = Math.min(
    current.horizon,
    position + ((now - last) * Number(byId("speed").value)) / 1000,
  );
  last = now;
  paint();
  if (position >= current.horizon) pause();
  else frame = requestAnimationFrame(tick);
}
function seek(time) {
  pause();
  position = time;
  paint();
}
slider.oninput = () => seek(Number(slider.value));
play.onclick = () => {
  if (frame) return pause();
  if (position >= current.horizon) position = 0;
  last = performance.now();
  floor.classList.add("playing");
  play.textContent = "Pause";
  play.setAttribute("aria-pressed", "true");
  frame = requestAnimationFrame(tick);
};
byId("jump").onclick = () => seek(current.outage.start);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pause();
});
export function playback(settings) {
  const reset = current?.orders !== settings.orders;
  current = settings;
  slider.max = settings.horizon;
  play.disabled = slider.disabled = false;
  byId("jump").disabled = !settings.outage;
  stations.forEach((station, i) => {
    station.onclick = () => {
      const active = settings.plan.ops.find(
        (o) => o.machine === i && o.start <= position && position < o.end,
      );
      const outage = settings.outage;
      if (
        outage?.machine === i &&
        position >= outage.start &&
        position < outage.start + outage.duration
      )
        return seek(outage.start + outage.duration);
      if (active) {
        pause();
        settings.choose(active.job);
        byId("chart").scrollIntoView({ block: "center" });
        return;
      }
      const jobs = settings.plan.ops
        .filter((op) => op.machine === i)
        .sort((a, b) => a.start - b.start);
      seek((jobs.find((op) => op.start > position) ?? jobs[0])?.start ?? 0);
    };
  });
  if (reset) seek(settings.outage?.start ?? 0);
  else paint();
}
