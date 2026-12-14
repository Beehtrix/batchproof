# Contributing to BatchProof

A useful first contribution can be a reproducible bug report, a clearer example, a keyboard accessibility fix or a test that catches a scheduling error. Read the [code of conduct](CODE_OF_CONDUCT.md) and use the [private reporting process](SECURITY.md) for security concerns.

## Pick a task

Browse [good first issues](https://github.com/SurajSanap/batchproof/labels/good%20first%20issue) or [requests for help](https://github.com/SurajSanap/batchproof/labels/help%20wanted). Comment on the issue with your approach so others can coordinate. For a new feature or a change to the scheduling objective, open a proposal describing the shop-floor decision it improves.

## Run a local copy

Fork the repository on GitHub, replace YOUR-USERNAME below, and use Node.js 22 or later.

```sh
git clone https://github.com/YOUR-USERNAME/batchproof.git
cd batchproof
git remote add upstream https://github.com/SurajSanap/batchproof.git
git switch -c fix/short-description
npm start
```

Visit http://127.0.0.1:8787. The runtime needs no package installation or API keys. Stop the server with Ctrl+C. The local gateway stores observations in the ignored .batchproof-feed.json file. Use synthetic data for examples and bug reports.

## Find the right files

| Area | Starting points |
| --- | --- |
| Studio and navigation | docs/index.html, docs/app.mjs, docs/style.css, docs/studio.css |
| Scheduling and maintenance | docs/solver.mjs, docs/windows.mjs, docs/trend.mjs |
| Gateway and background work | server.mjs, telemetry.mjs, compute.mjs, docs/worker.mjs |
| Research replay | docs/bearing.mjs, docs/lab.mjs, research/train.mjs |
| Verification | tests/*.test.mjs and tests/browser.cjs |

GitHub Pages publishes the contents of docs/. Use relative URLs under the project path. Register new browser assets in both server.mjs and docs/offline.js. Keep telemetry, credentials and unpublished data outside docs/. Rebuild the generated benchmark only through the [research workflow](README.md#bearing-research-benchmark).

## Check your work

Run `npm test` for the Node suite. The required verify job also runs Oxlint's JavaScript correctness checks and annotates findings on GitHub. To reproduce the checks locally, install Google Chrome for the browser suite and run the following from the repository root.

```sh
npm ci --ignore-scripts
npm run lint
npm test
npm run test:browser
git diff --check
```

The browser suite starts an isolated local server and exercises live signals, maintenance, downloads and offline reload. Use the default target to keep test events away from a working gateway. On Windows PowerShell, use npm.cmd if script execution is restricted.

Match the surrounding JavaScript style. Keep each pull request focused. Include a regression test for changed behavior, especially machine overlap, operation order, interrupted work, stale readings and data leakage. For UI changes, test a narrow screen and keyboard navigation. For research changes, state the training split, baseline, units and failure cases.

## Submit a pull request

Stage any new files explicitly by path before committing.

```sh
git add -p
git commit -m "Describe the behavior change"
git push -u origin HEAD
```

Open a pull request from your fork into SurajSanap/batchproof main. Link the issue with `Closes #123`, describe what changed and list checks you ran. The verify job must pass and conversations must be resolved. Update your branch from upstream/main if GitHub reports it is behind.

Maintainers review changes through GitHub. Merging to main deploys the browser app automatically. By submitting code or documentation you agree to license that contribution under the [MIT license](LICENSE). Identify any third-party material and its terms in your PR.
