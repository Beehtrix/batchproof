# BatchProof

[![Planner checks](https://github.com/SurajSanap/batchproof/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/SurajSanap/batchproof/actions/workflows/check.yml) [![License MIT](https://img.shields.io/badge/license-MIT-5140bd)](LICENSE)

A scheduling and disruption recovery workbench for small print shops. When a press stops mid-shift, decide which jobs to reroute, which commitments are exposed and how much schedule churn the recovery requires.

[Open the live planner](https://surajsanap.github.io/batchproof/) · [Merged milestones](https://github.com/SurajSanap/batchproof/pulls?q=is%3Apr+is%3Amerged)

<img width="1920" height="1080" alt="image" src="https://github.com/user-attachments/assets/b521af49-221b-4a6e-bc4a-0ed964a53735" />

<img width="1920" height="1080" alt="image" src="https://github.com/user-attachments/assets/c480551e-f646-41d1-ba40-c1085f8acca9" />

## Get started

Use Node.js 22 or later. The planner runs locally without API keys or a database.

```sh
git clone https://github.com/SurajSanap/batchproof.git
cd batchproof
npm start
```

Open http://127.0.0.1:8787. Run `npm test` in another terminal. The [contributor guide](CONTRIBUTING.md) covers browser tests, the project layout and pull requests.

## Join the project

Pick a [good first issue](https://github.com/SurajSanap/batchproof/labels/good%20first%20issue), browse [requests for help](https://github.com/SurajSanap/batchproof/labels/help%20wanted), or [report a bug or propose a feature](https://github.com/SurajSanap/batchproof/issues/new/choose). Design, accessibility, documentation and research contributions are welcome.

Follow the [code of conduct](CODE_OF_CONDUCT.md). Report vulnerabilities through the [security policy](SECURITY.md).

## Try a recovery

Home opens with a two-hour Press A outage at 08:30. Compare Original, Disrupted and Recovery to see how the shift changes. Disrupted keeps the original queues through the stop. Pick a colored operation, then select **Trace in studio** to follow that order. **Help** searches the built-in guides and takes you to the relevant controls, even offline.

In Studio, edit orders to change processing times, deadlines or priorities. Replan after changing downtime. Studio summary cards and commitments always compare recovery with queue replay.

Press Play shift to follow the five machines, or scrub to a specific minute. Select a working machine to trace its order, an offline machine to jump to restart, or an idle machine to find its next job. The schedule tabs also change playback. Normal speed advances ten simulated minutes per second.

The public app computes in a browser worker. Edits live in memory until reset or reload. Use Scenarios to save named plans in this browser, compare recovery results or import a JSON export. Each saved plan contains the order book and outage. Reopening recalculates the schedules. The studio supports same-day times through 23:59. Customer names appear in local saves and exports.

## Choose a recovery goal

Try **Challenge** to practice three dispatch decisions. Each round runs the demo through all three scheduling policies and assigns illustrative costs to lateness and machine moves. Choose a plan to reveal the arithmetic and the lowest-cost option. This exercise runs separately from your order book.

### One worked example

Two orders, one priority customer. The model compares each order's ready time with its due time ([`metrics` in `docs/solver.mjs`](docs/solver.mjs)):

| Order | Weight | Due | Ready | Delay | Minutes late | Weighted delay |
|---|---|---|---|---|---|---|
| Atlas Coffee | 1 | 100 | 105 | 5 | 5 | 5 |
| Field Notes | 2 | 140 | 145 | 5 | 5 | 10 |

Late orders: 2. Total minutes late: 5 + 5 = 10. Weighted delay: 5×1 + 5×2 = 15.

A second plan sends Atlas Coffee on time and Field Notes later:

| Order | Weight | Due | Ready | Delay | Minutes late | Weighted delay |
|---|---|---|---|---|---|---|
| Atlas Coffee | 1 | 100 | 98 | 0 | 0 | 0 |
| Field Notes | 2 | 140 | 160 | 20 | 20 | 40 |

Late orders: 1, down from 2. Total minutes late: 20, up from 10. Weighted delay: 40, up from 15.

That is why "more orders on time" and "less delay" are separate goals: one late priority order can weigh more than two late small ones. Priority delay sorts by weighted delay first, most on time sorts by the late count first.

**Repair buffer.** The buffer is the downtime an order can still absorb with the queues fixed. Atlas Coffee is already late in the first plan, so it has no displayed buffer there. In the second plan it finishes at 98 against a due time of 100, and the solver adds the downstream slack to those two spare minutes, so the table alone does not show five minutes. Take Atlas Coffee in the second plan: if it depends on the repair and has no downstream idle time to absorb delays, it can absorb two extra minutes of repair and still finish at minute 100, and a third extra minute makes it late. A zero buffer means one extra minute makes that order late, so a zero-buffer order is the one to watch when repair overruns. See the `repairMargins` calculation in [`docs/solver.mjs`](docs/solver.mjs).

All goals start with the same pre-outage plan. **Priority delay** minimizes weighted minutes late. **Most on time** minimizes missed deadlines first, so an individual order may wait longer. **Keep machines** keeps every operation on its assigned machine and allows resequencing. In the simulated demo, switching from priority delay to most on time increases on-time orders from four to seven and increases total delay from 55 to 155 minutes. Use the scenario library to compare your own trade-offs.

Open **Dispatch** to review the recovery plan by machine. Filter to changed operations or machine moves, trace a job on the timeline, or print the filtered queues. Interrupted operations include their pause and resume times. The listed processing minutes exclude downtime.

## Local server and automation

**Offline access** activates after the first successful visit in a browser that supports service workers on HTTPS or localhost. Reopen the same URL to use the cached studio and saved scenarios. Online visits refresh the app files. Clearing site data removes the cache and locally saved scenarios. The API still requires the local Node server.

The optional top-level JSON field `policy` accepts `priority` (default), `deadlines` or `fixed`. Earlier exports default to priority delay.

Run `node server.mjs` with Node 22+ and open http://127.0.0.1:8787. The local server serves the board, GET /health and POST /api/plan. The GitHub Pages deployment serves the browser app only.

Replay an exported plan from the directory containing the download.

```sh
curl -H "Content-Type: application/json" --data-binary @batchproof-plan.json http://127.0.0.1:8787/api/plan
```

The request only needs the following two fields.

```json
{
  "orders": [{"id":"A1","name":"Atlas","times":[50,30,20],"due":150,"weight":2}],
  "outage": {"machine":0,"start":30,"duration":120}
}
```

Supply 1–20 unique orders. Stage times and downtime range from 1 to 480 minutes. Weight is 1 or 2. Due times are 1–1440 minutes after 08:00. Machine indices 0–4 follow the board from top to bottom. Operation job indices follow input order. Each result includes unweighted total lateness in `minutes` and weighted lateness in `penalty`. An improvement in weighted lateness can increase unweighted delay. The API caps requests at 64 KiB and runs up to two worker threads concurrently. Retry HTTP 503 responses after other plans finish.

## Release milestones

1. Build a finite-capacity scheduler and a simulator for replaying the original queues under downtime. Verify precedence, resource exclusivity and frozen work.
2. Give dispatchers an editable order book, machine timeline, breakdown controls and plan comparison.
3. Expose the same engine over HTTP, ship a reproducible plan export and publish the workbench with automated checks.
4. Compute repair buffers by propagating delay through job routes and machine queues.

## Machine data gateway

Open **Machine signals** in the [public studio](https://surajsanap.github.io/batchproof/) and select **Start demo**. Press A goes down after three seconds. Review the simulated queue delay and machine moves, then select **Apply to studio**. Select **Report repair** to clear the signal. The applied scenario remains available for analysis. Demo events stay inside the tab.

The local Node studio connects automatically to the gateway. An active outage previews a new schedule using the displayed orders and recovery goal. The simulation assumes work followed the baseline up to the supplied outage minute. Apply replaces the studio outage. The software never sends commands to equipment. Stale, uncertain and bad readings cannot initiate a preview. Disconnection and multiple confirmed outages suspend the recommendation. Reconnection refreshes the full snapshot.

Run `node server.mjs` on the computer running your data adapter. Send one JSON reading per POST to `http://127.0.0.1:8787/api/readings`. Try this synthetic Press A incident in PowerShell on a test instance.

```powershell
$reading = @{
  machine = 0
  observedAt = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
  quality = 'good'
  state = 'down'
  start = 30
  duration = 90
}
Invoke-RestMethod -Uri http://127.0.0.1:8787/api/readings -Method Post -ContentType application/json -Body ($reading | ConvertTo-Json)
```

Use machine indices 0–4 in board order. Supply the source observation time in UTC milliseconds, quality (`good`, `uncertain`, `bad`) and state (`running`, `idle`, `down`). Down readings also need the original outage start in minutes after 08:00 (0–959) and estimated total downtime (1–480 minutes). An adapter must translate its plant clock into these shift coordinates. Send fresh observations at least once a minute, retaining the original start while down. Send a newer running or idle report to clear the incident.

GET `/api/stream` returns server-sent events. Subscribers receive a complete snapshot on connect and after each accepted observation. The server compares timestamps per machine, ignores duplicates and older readings, and returns HTTP 409 for conflicting readings at the same time. Readings more than five seconds ahead of the server clock are rejected. The single-process local server retains the five latest machine states and 30 recent events in a Git-ignored file. Only one server should write that file.

The design uses source timestamps and quality inspired by [OPC UA DataValue](https://reference.opcfoundation.org/specs/OPC-10000-4/7.11.1). A plant gateway supplies normalized HTTP messages. Scheduling decisions draw on [Vieira, Herrmann and Lin’s framework](https://isr.umd.edu/Labs/CIM/projects/jos-rescheduling.pdf) and [event-driven rescheduling under breakdowns](https://www.mdpi.com/2079-9292/11/2/249).

## Planning preventive maintenance

Open [Machine health](https://surajsanap.github.io/batchproof/#maintenance). The rising example simulates Press A from 08:10 to 08:25. At the example limit of 3.8 mm/s it projects a crossing at 08:45. Select **Compare starts** and apply the 08:35 maintenance stop to Studio. This uses the displayed order book and its original no-outage schedule. One stop can be simulated at a time.

Choose **Import CSV** for a historical replay. Use the [sample file](docs/sample-vibration.csv) format with 2–90 rows, a header of `shiftMinute,vibration`, strictly increasing shift minutes and positive RMS vibration velocity in mm/s. Choose **Local gateway** on the Node server for streaming data. Set the appropriate service limit for your operating conditions. The example limit is synthetic. A single spike, a sustained rise and an already crossed limit have different outcomes.

The local Studio shows **Review vibration** for a sustained elevation in fresh running readings, even before you enter a limit. Selecting the alert opens the affected machine. Service limits are specific to each machine and source for this browser tab. Reloading or resetting the demo clears them. Stale or unreliable readings remove the alert and invalidate pending window recommendations.

The trend model uses the first eight comparable readings for the baseline. The elevation threshold adds the larger of 4.5 median absolute deviations and 10% of baseline. A projection requires three elevated readings, a consistent upward Theil–Sen slope over the last eight readings and sufficient rise relative to residual noise. Projections extend at most four recent window lengths or 240 minutes, whichever is shorter. Two consecutive readings at the limit pause the window search. The estimate concerns a user-specified threshold under continued load. No measured press failure times were available.

For condition monitoring, send two additional fields on running observations. Use `vibration` for positive RMS vibration velocity in mm/s and `shiftMinute` for elapsed whole minutes since 08:00 (0–959). Use comparable measurements at a consistent load, location and cadence. The gateway keeps up to 90 consecutive samples per machine. An idle, stopped, unmeasured or unreliable reading clears the series. A shift clock rollback or a gap over two minutes starts a new series. Existing state-only senders continue to work.

POST `/api/maintenance` accepts the same `orders` and optional `policy` as the planner. Replace `outage` with `"options": {"machine": 0, "duration": 30, "earliest": 25, "latest": 180}`. Both bounds refer to the start minute, inclusive. The solver excludes starts during an operation already underway on that machine. It ranks up to 13 feasible starts (7 for over 10 orders), prioritizing boundaries and idle gaps. The response reports `feasibleCount`, `sampled` and ranked `windows`. Each window can be used as the outage for a new shift simulation.

## Bearing research benchmark

In the [Bearing lab](https://surajsanap.github.io/batchproof/#bearing-lab), scrub the time axis to compare each forecast with the observed outcome. Try Bearing 1.2 for a warning 20 minutes before the endpoint, Bearing 2.2 for an early warning and Bearing 1.1 for a miss.

The research replay uses all 15 accelerated XJTU-SY bearing tests. Each model learns from 14 complete bearings and is evaluated on the remaining bearing. Across the 15 folds there are 9,066 evaluation points. The target is minutes until the recorded test endpoint, capped at 90. This experiment does not establish a lifetime model for printing machinery.

The first ten RMS readings on each axis define a baseline median. From minute ten onward we take the greater of the two trailing five-sample median ratios, rounded to hundredths. Two monotone regressions fit the capped remaining time and the share of observations ending within 30 minutes. Training weights each observation equally. The terminal sample is excluded from training and scoring. A warning requires three consecutive scores of at least 50%. Each run is counted once, at its first warning.

| Held-out evaluation | Model | Training-median baseline |
| --- | ---: | ---: |
| Mean absolute error, equal weight per bearing | 19.3 min | 25.1 min |
| Mean absolute error, equal weight per observation | 7.8 min | 6.3 min |

The long runs dominate the second measure, where the constant forecast wins. Five first warnings fell within the final 30 minutes, four came earlier and six never triggered. All 15 tests reached an endpoint, so these results cannot measure a false alarm rate on continuously healthy equipment.

To reproduce the fit, download the [pinned feature table](https://raw.githubusercontent.com/bhavjeetsinghh/bearing-early-warning-transfer/85b244f6e39668836a9bd1f601b5ff2cd1f439d9/data/xjtu_features.csv) outside the checkout and run `node research/train.mjs path/to/xjtu_features.csv`. The script checks the SHA-256 digest. The generated asset contains rounded indicators, fitted curves and validation summaries. The test suite refits each fold using the other bearings.

Sources include the [XJTU-SY data authors](https://github.com/WangBiaoXJTU/xjtu-sy-bearing-datasets), Biao Wang, Yaguo Lei, Naipeng Li and Ningbo Li, [A Hybrid Prognostics Approach for Estimating Remaining Useful Life of Rolling Element Bearings](https://doi.org/10.1109/TR.2018.2882682), IEEE Transactions on Reliability 69(1), 401–412 (2020), and [Bhavjeet Singh’s processed features](https://github.com/bhavjeetsinghh/bearing-early-warning-transfer). The use of a past-only baseline draws on [causal degradation research](https://www.mdpi.com/2075-1702/14/9/1030).

## When repairs run long

Adjust **Repair overrun** to explore uncertainty with the selected recovery queues held fixed. The model gives equal probability to each whole-minute extension from zero to the slider maximum. It propagates remaining slack through job and machine dependencies, then calculates expected total lateness and missed deadlines. For example, a 30-minute buffer with a maximum 60-minute overrun gives 30 late outcomes among 61 possible extensions. These are conditional simulations based on the chosen range. They use no historical repair data.

Run the repair stress test to see seven possible downtime durations for the displayed order book, machine and outage start. Each row compares the original queues with a fresh recovery search. Select a row to inspect the restart, late orders, moves and finish time. Apply estimate replaces the current outage with that scenario. The estimates are what-if calculations, with no probabilities attached.

The repair buffer gives the extra downtime each on-time order can absorb with assignments and queue order fixed. A zero means one additional minute makes that order late. The solver tracks the longest path from machine restart to packing, accounting for idle time and partially completed work. In the demo, Common Goods has zero buffer and Oak & Pine has 30 minutes. In JSON, `repairMargins` follows input order. A null entry indicates an already late or independent order.

## Model

Time is integer minutes from shift start. Each order flows through printing, finishing and packing. Parallel machines in a stage are interchangeable. Each machine runs one operation at a time. A breakdown pauses a running operation and it resumes on the same machine. Earlier starts are frozen.

The solver explores different dispatch sequences and machine assignments using bounded beam search. Its default objective prioritizes weighted minutes late, then missed deadlines, reassignment count and makespan. Replaying the original queues supplies a feasible fallback. Results are heuristic. Setup, material availability, staffing and shift breaks are outside this model.

## Support BatchProof

If BatchProof helps you plan a shift, you can support its maintainer, Suraj Sanap, through [GitHub Sponsors](https://github.com/sponsors/SurajSanap) or [Ko-fi](https://ko-fi.com/surajsanap17581). Sponsorship is optional. Bug reports, examples and code contributions are welcome too.

## License and data attribution

BatchProof code and documentation use the [MIT license](LICENSE). The research dataset and upstream feature table retain their providers’ terms. See the [benchmark attribution and reproduction steps](#bearing-research-benchmark) for the sources behind the derived indicators in docs/benchmark.json.
