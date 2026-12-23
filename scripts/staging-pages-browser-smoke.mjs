import assert from "node:assert/strict";
import { chromium } from "playwright";

const baseUrl = (process.env.STAGING_PAGES_URL || "https://combinze-staging.pages.dev").replace(/\/$/, "");
const stagingWorker = (process.env.STAGING_WORKER_URL || "https://combinze-chat-staging.reedyjhaddon.workers.dev").replace(/\/$/, "");
const productionHosts = [
  "xijmhboevhtjqlirdsoc.supabase.co",
  "combinze-agent-router.reedyjhaddon.workers.dev",
  "aniable77.github.io"
];

const stagingSupabaseUrl = "https://dkpxnlfzmpbszodjfljl.supabase.co";
const stagingSupabasePublishableKey = "sb_publishable_FmMhv0H6a_qlLj2EuQwaCQ_t7_5U56l";

async function readStagingGoogleProviderStatus() {
  try {
    const response = await fetch(stagingSupabaseUrl + "/auth/v1/settings", {
      headers: { apikey: stagingSupabasePublishableKey },
      signal: AbortSignal.timeout(10000)
    });
    const settings = response.ok ? await response.json() : {};
    const googleEnabled = typeof settings.external?.google === "boolean"
      ? settings.external.google
      : null;
    return { httpStatus: response.status, googleProviderEnabled: googleEnabled };
  } catch {
    return { httpStatus: null, googleProviderEnabled: null };
  }
}

const stagingAuth = await readStagingGoogleProviderStatus();

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true
});
const pageErrors = [];
const productionRequests = [];
const posthogRequests = [];
const workerUsageResponses = [];
page.on("pageerror", error => pageErrors.push(error.message));
page.on("request", request => {
  const url = request.url();
  if (productionHosts.some(host => url.includes(host))) productionRequests.push(url);
  if (url.toLowerCase().includes("posthog.com")) posthogRequests.push(url);
});
page.on("response", response => {
  if (response.url() === stagingWorker + "/usage") workerUsageResponses.push(response.status());
});

let googleOAuthRedirectVerified = false;
let googleOAuthFailure = null;
function googleOAuthVerifiedMessage(failures, outcome) {
  return failures.length ? failures.join(" ") : null;
}
try {
  const response = await page.goto(baseUrl + "/", { waitUntil: "domcontentloaded", timeout: 45000 });
  assert.ok(response && response.ok(), "Hosted staging page should return HTTP 200.");
  assert.match(await page.title(), /^\[STAGING\]/i, "Browser title must clearly identify staging.");
  const deployedHtml = await response.text();
  assert.match(deployedHtml, /capture_performance:\s*false/,
    "Hosted staging source must include the beta's explicit performance-telemetry disable.");
  assert.doesNotMatch(deployedHtml, /capture_performance:\s*\{\s*web_vitals:\s*true/,
    "Hosted staging source must not re-enable Web Vitals capture.");
  assert.equal(
    await page.locator('meta[name="robots"]').getAttribute("content"),
    "noindex,nofollow",
    "Hosted staging page must remain excluded from search indexing."
  );

  const analyticsInitial = await page.evaluate(() => ({
    available: window.COMBINZE_ANALYTICS_AVAILABLE === true,
    consent: typeof window.combinzeGetAnalyticsConsent === "function"
      ? window.combinzeGetAnalyticsConsent()
      : "missing",
    storedChoice: localStorage.getItem("combinze_analytics_consent_v1"),
    bannerVisible: !!document.getElementById("analyticsConsentBanner") &&
      !document.getElementById("analyticsConsentBanner").hidden,
    sdkLoaded: !!(window.posthog && window.posthog.__loaded),
    posthogScripts: Array.from(document.scripts).filter(script =>
      new URL(script.src, location.href).hostname.toLowerCase().includes("posthog.com")
    ).length
  }));
  assert.equal(analyticsInitial.available, false,
    "Staging must fail closed when no PostHog credentials are injected.");
  assert.equal(analyticsInitial.consent, "pending",
    "A visitor with no saved choice must remain pending when analytics is unavailable.");
  assert.equal(analyticsInitial.storedChoice, null,
    "The app must not invent or silently persist an analytics choice.");
  assert.equal(analyticsInitial.bannerVisible, false,
    "The consent prompt should not appear when analytics is unavailable.");
  assert.equal(analyticsInitial.sdkLoaded, false,
    "The PostHog SDK must remain unloaded in an analytics-disabled staging build.");
  assert.equal(analyticsInitial.posthogScripts, 0,
    "The staging page must not include a PostHog script tag.");
  assert.deepEqual(posthogRequests, [],
    "The analytics-disabled staging page must not contact PostHog.");

  // Probe only whether the staging Google OAuth provider is configured. Stop
  // at Google's authorization page: never enter credentials or create users.
  const oauthPage = await browser.newPage({ viewport: { width: 390, height: 844 } });
  try {
    const oauthProductionRequests = [];
    let oauthEndpointResult = null;
    let resolveOAuthEndpoint;
    const oauthEndpointResponse = new Promise(resolve => { resolveOAuthEndpoint = resolve; });
    oauthPage.on("request", request => {
      if (productionHosts.some(host => request.url().includes(host))) {
        oauthProductionRequests.push(request.url());
      }
    });
    await oauthPage.route("**/auth/v1/authorize**", async route => {
      try {
        const response = await route.fetch({ maxRedirects: 0 });
        const headers = response.headers();
        let redirectHost = null;
        let clientIdPresent = false;
        let redirectUri = null;
        let authErrorCode = null;
        let authErrorMessage = null;
        try {
          const location = headers.location;
          if (location) {
            const destination = new URL(location);
            redirectHost = destination.hostname;
            clientIdPresent = !!destination.searchParams.get("client_id");
            redirectUri = destination.searchParams.get("redirect_uri");
          }
        } catch {}
        try {
          const payload = JSON.parse(await response.text());
          authErrorCode = typeof payload.code === "string" ? payload.code.slice(0, 100) : null;
          const message = [payload.msg, payload.message, payload.error_description, payload.error]
            .find(value => typeof value === "string" && value.length > 0);
          authErrorMessage = message ? message.slice(0, 240) : null;
        } catch {}
        oauthEndpointResult = {
          status: response.status(),
          redirectHost,
          clientIdPresent,
          redirectUri,
          authErrorCode,
          authErrorMessage
        };
      } catch (error) {
        oauthEndpointResult = { requestError: String(error).slice(0, 240) };
      }
      resolveOAuthEndpoint(oauthEndpointResult);
      await route.fulfill({
        status: 200,
        contentType: "text/plain",
        body: "Staging OAuth availability probe captured. No sign-in was completed."
      });
    });
    const oauthLanding = await oauthPage.goto(baseUrl + "/", {
      waitUntil: "domcontentloaded",
      timeout: 45000
    });
    assert.ok(oauthLanding && oauthLanding.ok(),
      "Hosted staging page must load before the OAuth availability probe.");
    await oauthPage.locator("#introGetStarted").click();
    await oauthPage.locator("#authScreen").waitFor({ state: "visible", timeout: 10000 });
    await oauthPage.locator("#googleAuth").click({ noWaitAfter: true });
    await Promise.race([
      oauthEndpointResponse,
      oauthPage.waitForTimeout(10000).then(() => null)
    ]);
    const oauthOutcome = oauthEndpointResult || { requestError: "No staging Auth response was captured." };
    const oauthFailures = [];
    if (!oauthEndpointResult) {
      oauthFailures.push("No staging Auth response was captured: " + JSON.stringify(oauthOutcome));
    } else {
      if (oauthEndpointResult.status !== 302) {
        oauthFailures.push("Expected HTTP 302 from staging Auth; received " + oauthEndpointResult.status +
          ": " + (oauthEndpointResult.authErrorMessage || JSON.stringify(oauthOutcome)));
      }
      if (oauthEndpointResult.redirectHost !== "accounts.google.com") {
        oauthFailures.push("Expected redirect host accounts.google.com; received " +
          String(oauthEndpointResult.redirectHost));
      }
      if (oauthEndpointResult.clientIdPresent !== true) {
        oauthFailures.push("Google OAuth redirect did not include a client ID.");
      }
      if (oauthEndpointResult.redirectUri !== "https://dkpxnlfzmpbszodjfljl.supabase.co/auth/v1/callback") {
        oauthFailures.push("Google OAuth redirect did not use the dedicated staging Supabase callback.");
      }
    }
    if (oauthProductionRequests.length) {
      oauthFailures.push("The staging OAuth flow contacted a production host: " +
        oauthProductionRequests.join(", "));
    }
    googleOAuthRedirectVerified = oauthFailures.length === 0;
    googleOAuthFailure = googleOAuthVerifiedMessage(oauthFailures, oauthOutcome);
  } finally {
    await oauthPage.close();
  }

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
  const directUsage = await page.evaluate(async workerUrl => {
    const response = await fetch(workerUrl + "/usage");
    let body = {};
    try { body = await response.json(); } catch {}
    return {
      status: response.status,
      body
    };
  }, stagingWorker);
  assert.equal(directUsage.status, 200,
    "The isolated staging Worker's usage endpoint must be reachable from the hosted Pages origin.");
  assert.ok(Number.isFinite(directUsage.body.used) && Number.isFinite(directUsage.body.limit),
    "Worker usage response must include numeric counters.");
  assert.deepEqual(productionRequests, [],
    "The staging guest flow must not send requests to production Pages, Supabase, or Worker endpoints.");
  assert.deepEqual(posthogRequests, [],
    "The staging guest flow must not send analytics requests when PostHog is not configured.");
  assert.deepEqual(pageErrors, [], "The hosted staging guest flow must not throw page errors.");

  console.log(JSON.stringify({
    status: "passed",
    pagesOrigin: new URL(baseUrl).origin,
    viewport,
    guestMode: "entered successfully; device-local mode enabled",
    googleOAuth: googleOAuthRedirectVerified
      ? "staging provider redirect target verified; callback execution and account login not tested"
      : "blocked: " + (googleOAuthFailure || "not verified"),
    analytics: "disabled; no consent choice, SDK load, or PostHog network requests",
    stagingWorkerUsage: { status: directUsage.status, used: directUsage.body.used, limit: directUsage.body.limit },
    productionRequests: productionRequests.length,
    posthogRequests: posthogRequests.length,
    stagingAuth,
    pageErrors: pageErrors.length
  }, null, 2));
  if (!googleOAuthRedirectVerified) {
    throw new Error("Google OAuth provider probe failed after hosted guest acceptance: " +
      (googleOAuthFailure || "provider is not enabled"));
  }
} finally {
  await browser.close();
}
