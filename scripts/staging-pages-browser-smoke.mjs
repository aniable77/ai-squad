import assert from "node:assert/strict";
import { chromium } from "playwright";

const baseUrl = (process.env.STAGING_PAGES_URL || "https://combinze-staging.pages.dev").replace(/\/$/, "");
const stagingWorker = (process.env.STAGING_WORKER_URL || "https://combinze-chat-staging.reedyjhaddon.workers.dev").replace(/\/$/, "");
const productionHosts = [
  "xijmhboevhtjqlirdsoc.supabase.co",
  "combinze-agent-router.reedyjhaddon.workers.dev",
  "aniable77.github.io"
];

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true
});
const pageErrors = [];
const productionRequests = [];
const workerUsageResponses = [];
page.on("pageerror", error => pageErrors.push(error.message));
page.on("request", request => {
  const url = request.url();
  if (productionHosts.some(host => url.includes(host))) productionRequests.push(url);
});
page.on("response", response => {
  if (response.url() === stagingWorker + "/usage") workerUsageResponses.push(response.status());
});

try {
  const response = await page.goto(baseUrl + "/", { waitUntil: "domcontentloaded", timeout: 45000 });
  assert.ok(response && response.ok(), "Hosted staging page should return HTTP 200.");
  assert.match(await page.title(), /^\[STAGING\]/i, "Browser title must clearly identify staging.");
  assert.equal(
    await page.locator('meta[name="robots"]').getAttribute("content"),
    "noindex,nofollow",
    "Hosted staging page must remain excluded from search indexing."
  );

  await page.locator("#introGetStarted").click();
  await page.locator("#authScreen").waitFor({ state: "visible", timeout: 10000 });
  await page.locator("#guestMode").click();
  await page.locator("#app").waitFor({ state: "visible", timeout: 15000 });

  const skip = page.locator("#onboardingSkip");
  if (await skip.isVisible().catch(() => false)) {
    await skip.click();
    await page.locator("#onboardingOverlay").waitFor({ state: "hidden" });
  }

  await page.locator("#messages").waitFor({ state: "visible", timeout: 10000 });
  await page.waitForFunction(
    () => localStorage.getItem("combinze_guest_mode") === "1",
    null,
    { timeout: 10000 }
  );

  const viewport = await page.evaluate(() => ({
    innerWidth: window.innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    appVisible: getComputedStyle(document.getElementById("app")).display !== "none",
    composerVisible: !!document.querySelector("textarea, #chatInput, #messageInput")
  }));
  assert.ok(viewport.appVisible, "Guest workspace should be visible.");
  assert.ok(viewport.documentWidth <= viewport.innerWidth + 1,
    "The guest workspace must not overflow horizontally on a 390px phone viewport.");
  assert.ok(workerUsageResponses.some(status => status === 200),
    "The hosted app should reach the isolated staging Worker's usage endpoint successfully.");
  assert.deepEqual(productionRequests, [],
    "The staging guest flow must not send requests to production Pages, Supabase, or Worker endpoints.");
  assert.deepEqual(pageErrors, [], "The hosted staging guest flow must not throw page errors.");

  console.log(JSON.stringify({
    status: "passed",
    pagesOrigin: new URL(baseUrl).origin,
    viewport,
    guestMode: "entered successfully; device-local mode enabled",
    stagingWorkerUsage: workerUsageResponses,
    productionRequests: productionRequests.length,
    pageErrors: pageErrors.length
  }, null, 2));
} finally {
  await browser.close();
}
