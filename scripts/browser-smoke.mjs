import assert from "node:assert/strict";
import { chromium } from "playwright";

const baseURL = (process.env.COMBINZE_BASE_URL || "https://aniable77.github.io/ai-squad/").replace(/\/$/, "");
const browser = await chromium.launch({ headless: true });
const failures = [];
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
page.on("pageerror", error => failures.push(error.message));

try {
  const response = await page.goto(baseURL + "/", { waitUntil: "domcontentloaded", timeout: 60000 });
  assert.ok(response && response.ok(), `Workspace returned HTTP ${response?.status()}`);
  await assert.doesNotReject(() => page.locator("#introGetStarted").waitFor({ state: "visible", timeout: 20000 }));
  await page.getByRole("heading", { name: /Four minds\./ }).waitFor({ state: "visible" });

  await page.locator("#introGetStarted").click();
  await page.locator("#guestMode").waitFor({ state: "visible", timeout: 10000 });
  await page.locator("#guestMode").click();
  await page.locator("#app").waitFor({ state: "visible", timeout: 15000 });
  // A fresh browser context starts the first-visit tour; dismiss it before testing navigation.
  const onboardingSkip = page.locator("#onboardingSkip");
  if (await onboardingSkip.isVisible()) await onboardingSkip.click();
  await page.locator("#userInput").waitFor({ state: "visible" });
  assert.equal(await page.locator("#userInput").getAttribute("aria-label"), "Message your squad");

  await page.locator("#menuBtn").click();
  await page.locator("#app").evaluate(el => { if (!el.classList.contains("menu-open")) throw new Error("Mobile navigation did not open"); });
  await page.locator("#backdrop").click({ force: true });
  await page.locator("#app").evaluate(el => { if (el.classList.contains("menu-open")) throw new Error("Mobile navigation did not close"); });

  // Exercise the same guest workspace across narrow phones, common mobile widths,
  // tablet, and desktop. Keep this as a layout-only check; do not send AI requests.
  for (const width of [320, 360, 375, 390, 430, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.locator("#userInput").waitFor({ state: "visible" });
    const dimensions = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      viewport: window.innerWidth
    }));
    assert.ok(
      dimensions.width <= dimensions.viewport + 1,
      `Horizontal overflow at ${width}px viewport: ${JSON.stringify(dimensions)}`
    );
  }

  for (const path of ["/status.html", "/support.html"]) {
    const result = await page.request.get(baseURL + path);
    assert.ok(result.ok(), `${path} returned HTTP ${result.status()}`);
    const body = await result.text();
    assert.ok(body.includes("<title>"), `${path} is missing a document title`);
  }

  assert.deepEqual(failures, [], "Browser runtime errors were reported");
  console.log("Browser smoke checks passed: workspace loads, intro/auth/guest entry, composer accessibility, mobile menu open/close, responsive layout at 320/360/375/390/430/768/1024/1440px, status/support routes, and no uncaught page errors.");
} finally {
  await browser.close();
}
