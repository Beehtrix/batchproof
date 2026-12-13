# BatchProof

A scheduling and disruption recovery workbench for small print shops. When a press stops mid-shift, decide which jobs to reroute, which commitments are exposed and how much schedule churn the recovery requires.

## Release plan

1. Build a finite-capacity scheduler and a simulator for replaying the original queues under downtime. Verify precedence, resource exclusivity and frozen work.
2. Give dispatchers an editable order book, machine timeline, breakdown controls and plan comparison.
3. Expose the same engine over HTTP, ship a reproducible plan export and publish the workbench with automated checks.

## Model

Time is integer minutes from shift start. Each order flows through printing, finishing and packing. Parallel machines in a stage are interchangeable. Each machine runs one operation at a time. A breakdown pauses a running operation and it resumes on the same machine. Earlier starts are frozen.

The solver explores different dispatch sequences and machine assignments using bounded beam search. It prioritizes weighted minutes late, then missed deadlines, reassignment count and makespan. Replaying the original queues supplies a feasible fallback. Results are heuristic. Setup, material availability, staffing and shift breaks are outside this model.

Run `node --test` on Node 22+.
