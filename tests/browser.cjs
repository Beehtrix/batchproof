const assert = require("node:assert/strict");
const { chromium } = require("playwright-core");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

async function verifyMaintenance(page, url) {
  const click = (selector) => page.locator(selector).first().click();
  const text = (selector) => page.locator(selector).innerText();
  await click("#healthTab");
  assert.equal(await text("#eta"), "20 min");
  await page.fill("#latest", "08:31");
  await click("#rank");
  await page.waitForFunction(() =>
    document.querySelector("#windowStatus").textContent.includes("interrupt"),
  );
  await page.fill("#latest", "08:45");
  await click("#rank");
  await click(".windowRow button");
  await page.waitForSelector("#dispatchTab:enabled");
  assert.equal(await page.inputValue("#start"), "08:35");
  assert.equal(await text("#stopKind"), "Planned maintenance");
  await click("#healthTab");
  await page.selectOption("#inputSource", "spike");
  assert.equal(await text("#eta"), "No estimate");
  await page.setInputFiles(
    "#sensorFile",
    join(__dirname, "../docs/sample-vibration.csv"),
  );
  await page.waitForFunction(
    () => document.querySelector("#inputSource").value === "csv",
  );
  assert.equal(await page.inputValue("#vLimit"), "");
  await page.fill("#vLimit", "3");
  assert.equal(await text("#eta"), "12 min");
  await page.fill("#vLimit", "1.5");
  assert.equal(await page.isDisabled("#rank"), true);
  if (new URL(url).hostname === "127.0.0.1") {
    const current = Date.now() - 1000;
    const rows = readFileSync(
      join(__dirname, "../docs/sample-vibration.csv"),
      "utf8",
    )
      .trim()
      .split(/\r?\n/)
      .slice(1);
    const post = async (data) => {
      const response = await page.request.post(
        new URL("/api/readings", url).href,
        { data: { machine: 0, quality: "good", state: "running", ...data } },
      );
      assert.equal(response.status(), 200);
    };
    for (const line of rows) {
      const [shiftMinute, vibration] = line.split(",").map(Number);
      await post({
        observedAt: current - (25 - shiftMinute) * 60000,
        shiftMinute,
        vibration,
      });
    }
    await click("#studioTab");
    await page.waitForSelector("#conditionAlerts button");
    assert.match(await text("#conditionAlerts"), /Elevated vibration/);
    await click("#conditionAlerts button");
    assert.equal(await page.inputValue("#inputSource"), "live");
    await page.fill("#vLimit", "3.8");
    await page.waitForFunction(
      () => document.querySelector("#eta").textContent === "20 min",
    );
    await click("#rank");
    await page.waitForSelector(".windowRow");
    await post({ observedAt: Date.now(), quality: "uncertain" });
    await page.waitForSelector(".windowRow", { state: "detached" });
    assert.equal(await page.locator("#conditionAlerts button").count(), 0);
    assert.equal(await page.isDisabled("#rank"), true);
  }
  await click("#labView");
  await page.waitForSelector("#labRun");
  assert.equal(await page.inputValue("#labMinute"), "141");
  await page.selectOption("#labRun", "Bearing1_1");
  assert.equal(await page.isDisabled("#labJump"), true);
  await page.selectOption("#labRun", "Bearing2_2");
  assert.match(await text("#labAlert"), /Early warning/);
  await click("#reset");
  await page.waitForSelector("#healthTab:enabled");
}

async function verify(page, url) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400) errors.push(response.url());
  });
  await page.goto(url);
  await page.waitForSelector("#boot", {state: "hidden"});
  await page.waitForSelector("#home .job");
  assert.match(await page.innerText("#figures"), /4 \/ 8/);
  await page.click('[data-preview="disrupted"]');
  assert.match(await page.innerText("#figures"), /2 \/ 8/);
  await page.click('[data-preview="baseline"]');
  assert.equal(await page.locator("#preview .down").count(), 0);
  await page.click('[data-preview="recovery"]');
  await page.locator("#preview .job").first().click();
  assert.equal(await page.locator("#preview .selected").count() >= 3, true);
  await page.click("#traceOrder");
  assert.match(await page.innerText("#hint"), /Packing/);
  await page.click("#homeTab");
  await page.click("#helpTab");
  await page.fill("#helpQuery", "zzzz");
  await page.waitForSelector("#noHelp");
  await page.fill("#helpQuery", "repair buffer");
  await page.click("#answers details:visible summary");
  await page.click("#answers details:visible button");
  await page.waitForSelector("#stress");
  await page.waitForSelector(".offline");
  await verifyMaintenance(page, url);
  const text = (selector) => page.locator(selector).innerText();
  const click = (selector) => page.locator(selector).first().click();
  await click("#monitor > summary");
  if (new URL(url).hostname === "127.0.0.1") {
    const send = async (state, quality = "good") => {
      const response = await page.request.post(
        new URL("/api/readings", url).href,
        {
          data: {
            machine: 1,
            observedAt: Date.now(),
            state,
            quality,
            start: 75,
            duration: 85,
          },
        },
      );
      assert.equal(response.status(), 200);
    };
    await send("down", "uncertain");
    await page.waitForSelector('[data-state="unverified"]');
    assert.equal(await page.isVisible("#applySignal"), false);
    await send("down");
    await page.waitForSelector("#applySignal:visible");
    assert.match(await text("#incident"), /Press B/);
    await send("running");
    await page.waitForSelector("#applySignal", { state: "hidden" });
    await click("#switchFeed");
  }
  await click("#sample");
  await click("#sample");
  await click("#applySignal");
  await page.waitForSelector("#duration:enabled");
  assert.equal(await page.inputValue("#duration"), "90");
  await click("#sample");
  await page.waitForSelector("#applySignal", { state: "hidden" });
  await click("#monitor > summary");
  await click("#reset");
  await page.waitForSelector("#duration:enabled");
  await page.fill("#overrun", "0");
  assert.match(await text("#forecast"), /55\.0 min/);
  await page.fill("#overrun", "60");
  assert.match(await text("#affected"), /49\.2%/);
  await click("#play");
  await page.waitForFunction(
    () => Number(document.querySelector("#scrub").value) > 31,
  );
  await click("#play");
  await click("#jump");
  await click(".offline");
  assert.equal(await text("#time"), "10:30");
  await click("#challengeTab");
  for (let i = 0; i < 3; i++) {
    await click("#options button");
    await page.waitForSelector(".winner");
    assert.match(await text("#verdict"), /points/);
    if (i < 2) await click("#next");
  }
  await click("#exit");
  await page.selectOption("#policy", "deadlines");
  await click("#scenario button");
  await page.waitForSelector("#policy:enabled");
  assert.match(await text("#stats"), /7 \/ 8/);
  await click("#reset");
  await click("#dispatchTab");
  await page.selectOption("#changeFilter", "moves");
  assert.equal(await page.locator(".task").count(), 5);
  await click(".task button");
  await click("#clear");
  await click("#testShift");
  await click(".estimate:nth-child(7)");
  await click("#applyDuration");
  await page.waitForSelector("#duration:enabled");
  assert.equal(await page.inputValue("#duration"), "165");
  await click("#edit");
  await click("#add");
  await page.locator("#editor input[type=text]").last().fill("Night shift");
  await click("#orders .primary");
  await page.waitForSelector("#rows tr:nth-child(9)");
  const nonPriorityAria = await page.locator("#rows tr").nth(8).locator("td").nth(1).ariaSnapshot();
  assert.doesNotMatch(nonPriorityAria, /Priority|★/);
  await click("#edit");
  await page.locator("#editor input[type=checkbox]").last().check();
  await click("#orders .primary");
  await page.locator("#rows tr").nth(8).locator(".sr-only").waitFor({ state: "attached" });
  const priorityAria = await page.locator("#rows tr").nth(8).locator("td").nth(1).ariaSnapshot();
  assert.match(priorityAria, /Night shift Priority/);
  assert.doesNotMatch(priorityAria, /★/);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    click("#export"),
  ]);
  await click("#library");
  await page.fill("#nickname", "Scenario A");
  await click("#saveForm .primary");
  await click("#dismiss");
  await click("#reset");
  await click("#library");
  await page.getByText("Compare", { exact: true }).click();
  await page.waitForSelector("#comparison table");
  assert.match(await text("#comparison"), /Scenario A/);
  await page.setInputFiles("#file", await download.path());
  await page.waitForSelector("#rows tr:nth-child(9)");
  await page.setViewportSize({ width: 375, height: 800 });
  assert.equal(await page.evaluate(() => document.body.scrollWidth), 375);
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await page.context().setOffline(true);
  await page.reload();
  await page.waitForSelector("#home .job");
  assert.equal(await page.evaluate(() => document.body.scrollWidth), 375);
  await page.click("#helpTab");
  await page.keyboard.press("Escape");
  await page.click("#launch");
  await page.waitForSelector(".offline");
  await click("#healthTab");
  assert.equal(await page.evaluate(() => document.body.scrollWidth), 375);
  await click("#labView");
  await page.waitForSelector("#labRun");
  assert.equal(await page.evaluate(() => document.body.scrollWidth), 375);
  await click("#studioTab");
  await click("#library");
  await page.getByText("Open", { exact: true }).click();
  await page.waitForSelector("#rows tr:nth-child(9)");
  await page.context().setOffline(false);
  assert.deepEqual(errors, []);
}

async function main() {
  const { server } = await import("../server.mjs");
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const page = await browser.newPage();
    page.setDefaultTimeout(15000);
    await verify(
      page,
      process.argv[2] || "http://127.0.0.1:" + server.address().port,
    );
    console.log("Browser journeys passed");
  } finally {
    server.close();
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
