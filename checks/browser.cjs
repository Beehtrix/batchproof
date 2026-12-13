const assert = require("node:assert/strict");
const { chromium } = require("playwright-core");

async function verify(page, url) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400) errors.push(response.url());
  });
  await page.goto(url);
  await page.waitForSelector(".offline");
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
  await page.waitForSelector(".offline");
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
