import { demo, solve, policies, machines } from "./solver.mjs";
const rounds = [
  {
    title: "The courier cutoff",
    machine: 0,
    start: 30,
    duration: 120,
    late: 70,
    move: 5,
    story: "A missed delivery means a separate courier trip.",
  },
  {
    title: "A short-handed crew",
    machine: 2,
    start: 75,
    duration: 90,
    late: 10,
    move: 85,
    story: "Two operators are away. Moving a job requires a supervisor.",
  },
  {
    title: "The overtime squeeze",
    machine: 0,
    start: 75,
    duration: 90,
    late: 25,
    move: 15,
    story: "This shift pays for every minute customers wait.",
  },
];
export function optionsFor(index) {
  const round = rounds[index];
  const { machine, start, duration } = round;
  return Object.entries(policies).map(([key, name]) => {
    const { minutes, late, moves } = solve(
      demo,
      { machine, start, duration },
      key,
    ).recovery;
    return {
      name,
      minutes,
      late,
      moves,
      cost: minutes + round.late * late + round.move * moves,
    };
  });
}

export function setupChallenge() {
  const $ = (id) => document.getElementById(id);
  const dialog = $("challenge");
  const next = $("next");
  let index = 0,
    score = 0,
    worker;
  function updateScore() {
    $("score").textContent = score + " / " + rounds.length + " best decisions";
  }
  function start() {
    const round = rounds[index];
    const start = round.start + 480;
    const time =
      Math.floor(start / 60)
        .toString()
        .padStart(2, "0") +
      ":" +
      String(start % 60).padStart(2, "0");
    $("round").textContent =
      "ROUND " +
      (index + 1) +
      " / " +
      rounds.length +
      " · " +
      machines[round.machine] +
      " · " +
      time +
      " · " +
      round.duration +
      " MIN DOWN";
    $("mission").textContent = round.title;
    $("briefing").textContent =
      round.story +
      " Pick the lowest cost for eight demo orders. Count 1 point per minute late, " +
      round.late +
      " per late order and " +
      round.move +
      " per machine move.";
    updateScore();
    next.disabled = true;
    next.textContent =
      index === rounds.length - 1 ? "Play again" : "Next round";
    $("options").replaceChildren();
    $("verdict").textContent = "Simulating three responses…";
    worker = new Worker("./worker.mjs", { type: "module" });
    worker.onerror = () => {
      $("verdict").textContent = "Simulation interrupted. Close and retry.";
    };
    worker.onmessage = ({ data }) => {
      worker.terminate();
      if (data.error) {
        $("verdict").textContent = data.error;
        return;
      }
      $("verdict").textContent =
        "Choose a plan to reveal its cost and scheduling goal.";
      const best = Math.min(...data.map((item) => item.cost));
      const options = data.slice();
      for (let i = options.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [options[i], options[j]] = [options[j], options[i]];
      }
      options.forEach((item, i) => {
        const button = document.createElement("button");
        button.innerHTML =
          "<b></b><span></span><span></span><span></span><strong></strong>";
        button.firstChild.textContent = "Plan " + String.fromCharCode(65 + i);
        const fields = button.querySelectorAll("span");
        fields[0].textContent = item.minutes + " min late";
        fields[1].textContent =
          item.late + " late " + (item.late === 1 ? "order" : "orders");
        fields[2].textContent = item.moves + " moves";
        button.onclick = () => {
          const won = item.cost === best;
          if (won) score++;
          updateScore();
          Array.from($("options").children).forEach((node, j) => {
            node.disabled = true;
            node.classList.toggle("winner", options[j].cost === best);
            node.lastChild.textContent = options[j].cost + " pts";
            node.firstChild.textContent = options[j].name;
          });
          button.classList.add("picked");
          $("verdict").textContent =
            (won
              ? "Lowest cost! "
              : "Your choice cost " + (item.cost - best) + " extra points. ") +
            item.minutes +
            " + " +
            item.late +
            " × " +
            round.late +
            " + " +
            item.moves +
            " × " +
            round.move +
            " = " +
            item.cost +
            " points.";
          next.disabled = false;
          next.focus({ preventScroll: true });
        };
        $("options").append(button);
      });
    };
    worker.postMessage({ mode: "challenge", round: index });
  }
  $("challengeTab").onclick = () => {
    index = score = 0;
    dialog.showModal();
    start();
  };
  $("exit").onclick = () => dialog.close();
  dialog.onclose = () => worker?.terminate();
  next.onclick = () => {
    index = (index + 1) % rounds.length;
    if (!index) score = 0;
    start();
  };
}
