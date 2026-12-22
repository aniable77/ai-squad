import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { chromium } from "playwright";

const baseURL = (process.env.COMBINZE_BASE_URL || "https://aniable77.github.io/ai-squad/").replace(/\/$/, "");
const isLocalPreview = ["127.0.0.1", "localhost"].includes(new URL(baseURL).hostname);
const browser = await chromium.launch({ headless: true });
const failures = [];
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
page.on("pageerror", error => failures.push(error.message));

if (isLocalPreview) {
  await page.addInitScript(() => {
    const state = {
      config: null,
      optedIn: false,
      optInCalls: 0,
      optOutCalls: 0,
      events: [],
      suppressedCaptures: 0,
      identities: [],
      resetCalls: 0,
      initCalls: 0
    };
    const mock = [];
    mock.__SV = 1;
    mock.__loaded = false;
    mock._i = [];
    mock.init = (token, config) => {
      state.initCalls += 1;
      mock.__loaded = true;
      state.config = { token, ...config };
      state.optedIn = config.opt_out_capturing_by_default !== true;
      mock._i.push([token, config]);
      const asset = document.createElement("script");
      asset.async = true;
      asset.src = "https://us-assets.i.posthog.com/static/array.js";
      document.head.appendChild(asset);
      if (typeof config.loaded === "function") config.loaded(mock);
    };
    mock.opt_in_capturing = () => {
      state.optedIn = true;
      state.optInCalls += 1;
      mock.push(["opt_in_capturing"]);
    };
    mock.opt_out_capturing = () => {
      state.optedIn = false;
      state.optOutCalls += 1;
      mock.push(["opt_out_capturing"]);
    };
    mock.capture = (name, properties) => {
      if (state.optedIn) {
        state.events.push({ name, properties: properties || {} });
        mock.push(["capture", name, properties || {}]);
      } else {
        state.suppressedCaptures += 1;
      }
    };
    mock.identify = id => {
      if (state.optedIn) {
        state.identities.push(id);
        mock.push(["identify", id]);
      }
    };
    mock.reset = () => {
      state.optedIn = false;
      state.identities = [];
      state.resetCalls += 1;
      mock.push(["reset"]);
    };
    window.__posthogMockState = state;
    window.posthog = mock;
  });
}

const MOCK_CHAT_REPLY = "Mocked Thinker reply: the guest conversation flow completed.";
const MOCK_IMAGE_PROMPT = "A blue test flower";
const MOCK_IMAGE_DATA = "data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=";
const MOCK_IMAGE_FAILURE_PROMPT = "A test image that triggers a temporary service error";
const mockedChatRequests = [];
const mockedImagePrompts = [];
let mockedUsageRequests = 0;
let mockedImageRequests = 0;
let mockedCloudConversationDeleteRequests = 0;
let mockedUnexpectedWorkerRequests = 0;
let mockedCloudMemoryRequests = 0;
let mockedCloudProjectRequests = 0;
const mockedPostHogRequests = [];

// Load a test-only configured analytics build and block all PostHog network traffic.
await page.route(baseURL + "/", async route => {
  const response = await route.fetch();
  const html = await response.text();
  const configured = html
    .replaceAll("__COMBINZE_POSTHOG_TOKEN__", "phc_test_consent_token")
    .replaceAll("__COMBINZE_POSTHOG_API_HOST__", "https://us.i.posthog.com");
  await route.fulfill({ response, body: configured });
});
for (const host of ["https://us-assets.i.posthog.com/**", "https://us.i.posthog.com/**"]) {
  await page.route(host, async route => {
    const url = new URL(route.request().url());
    mockedPostHogRequests.push({ method: route.request().method(), pathname: url.pathname });
    await route.abort();
  });
}

// Keep every Combinze Worker call inside this test isolated. In particular,
// never send a real AI request or touch production usage/account data.
await page.route("https://combinze-agent-router.reedyjhaddon.workers.dev/**", async route => {
  const request = route.request();
  const url = new URL(request.url());
  const origin = request.headers().origin || new URL(baseURL).origin;
  const corsHeaders = {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "Content-Type, Authorization",
    "access-control-max-age": "86400",
    "vary": "Origin"
  };

  if (request.method() === "OPTIONS") {
    await route.fulfill({ status: 200, headers: corsHeaders, body: "" });
    return;
  }

  if (url.pathname === "/usage" && request.method() === "GET") {
    mockedUsageRequests++;
    await route.fulfill({
      status: 200,
      headers: { ...corsHeaders, "content-type": "application/json" },
      body: JSON.stringify({
        used: 0,
        limit: 20,
        resetAt: new Date(Date.now() + 60 * 60 * 1000).toISOString()
      })
    });
    return;
  }

  if (url.pathname === "/image" && request.method() === "POST") {
    mockedImageRequests++;
    const payload = request.postDataJSON();
    mockedImagePrompts.push(payload.prompt);
    if (payload.prompt === MOCK_IMAGE_FAILURE_PROMPT) {
      await route.fulfill({
        status: 503,
        headers: { ...corsHeaders, "content-type": "application/json" },
        body: JSON.stringify({ error: "Image service temporarily unavailable." })
      });
      return;
    }
    if (payload.prompt !== MOCK_IMAGE_PROMPT) {
      await route.fulfill({
        status: 400,
        headers: { ...corsHeaders, "content-type": "application/json" },
        body: JSON.stringify({ error: "Unexpected image prompt in smoke test." })
      });
      return;
    }
    await route.fulfill({
      status: 200,
      headers: { ...corsHeaders, "content-type": "application/json" },
      body: JSON.stringify({ image: MOCK_IMAGE_DATA })
    });
    return;
  }

  if (url.pathname === "/chat" && request.method() === "POST") {
    mockedChatRequests.push(request.postDataJSON());
    await route.fulfill({
      status: 200,
      headers: { ...corsHeaders, "content-type": "application/json" },
      body: JSON.stringify({ reply: MOCK_CHAT_REPLY })
    });
    return;
  }

  mockedUnexpectedWorkerRequests++;
  await route.fulfill({
    status: 404,
    headers: { ...corsHeaders, "content-type": "application/json" },
    body: JSON.stringify({ error: `Unexpected mocked Worker request: ${request.method()} ${url.pathname}` })
  });
});

// Fail closed on the conversation REST endpoint so guest-mode deletion can never
// reach Supabase during this test. Count any attempted DELETE as a regression.
await page.route("https://xijmhboevhtjqlirdsoc.supabase.co/rest/v1/conversations**", async route => {
  if (route.request().method() === "DELETE") mockedCloudConversationDeleteRequests++;
  await route.fulfill({
    status: 503,
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ error: "Cloud conversation requests are blocked in this guest smoke test." })
  });
});

// Guest memory must remain device-local. Intercept any attempted cloud memory request.
await page.route("https://xijmhboevhtjqlirdsoc.supabase.co/rest/v1/squad_memories**", async route => {
  mockedCloudMemoryRequests++;
  await route.fulfill({
    status: 503,
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ error: "Cloud memory requests are blocked in this guest smoke test." })
  });
});

// Fail closed on cloud project sync: guest project CRUD must remain local.
await page.route("https://xijmhboevhtjqlirdsoc.supabase.co/rest/v1/projects**", async route => {
  mockedCloudProjectRequests++;
  await route.fulfill({
    status: 503,
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ error: "Cloud project requests are blocked in this guest smoke test." })
  });
});

try {
  const response = await page.goto(baseURL + "/", { waitUntil: "domcontentloaded", timeout: 60000 });
  assert.ok(response && response.ok(), `Workspace returned HTTP ${response?.status()}`);
  await assert.doesNotReject(() => page.locator("#introGetStarted").waitFor({ state: "visible", timeout: 20000 }));
  await page.getByRole("heading", { name: /Four minds\./ }).waitFor({ state: "visible" });

  // Verify the first-run intro uses a genuine one-column phone composition.
  const introLayout = await page.evaluate(() => {
    const hero = document.querySelector(".intro-hero");
    const copy = document.querySelector(".intro-copy");
    const stage = document.querySelector(".intro-stage");
    const columns = getComputedStyle(hero).gridTemplateColumns.trim().split(/\s+/).length;
    return {
      columns,
      copyBottom: copy.getBoundingClientRect().bottom,
      stageTop: stage.getBoundingClientRect().top,
      horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth + 1
    };
  });
  assert.equal(introLayout.columns, 1, "Phone intro must stack headline and squad artwork");
  assert.ok(introLayout.stageTop >= introLayout.copyBottom - 1, "Phone intro artwork must sit below the headline");
  assert.equal(introLayout.horizontalOverflow, false, "Phone intro must not overflow horizontally");

  await page.locator("#introGetStarted").click();
  await page.locator("#guestMode").waitFor({ state: "visible", timeout: 10000 });

  // Exercise the login/signup UI without creating an account or sending credentials.
  await page.locator("#authHeading").waitFor({ state: "visible" });
  assert.equal(await page.locator("#accountRecoveryNotice").isVisible(), true, "The beta must disclose that new username/password signup is paused");
  assert.match(await page.locator("#accountRecoveryNotice").innerText(), /New username\/password account creation is paused during this beta/i);
  assert.equal((await page.locator("#authHeading").textContent()).trim(), "Welcome back");
  assert.equal(await page.locator("#authEmail").getAttribute("placeholder"), "Username (or email)");
  assert.equal(await page.locator("#authSubmit").textContent(), "Log in");
  assert.equal(await page.locator("#authSwitch").count(), 0, "New username/password signup must not be offered during the beta");
  assert.equal(await page.locator("#googleAuth").isVisible(), true, "Google sign-in must remain available");
  await page.locator("#togglePasswordVisibility").click();
  assert.equal(await page.locator("#authPassword").getAttribute("type"), "text");
  await page.locator("#togglePasswordVisibility").click();
  assert.equal(await page.locator("#authPassword").getAttribute("type"), "password");

  await page.locator("#guestMode").click();
  await page.locator("#app").waitFor({ state: "visible", timeout: 15000 });
  // A fresh browser context starts the first-visit tour; dismiss it before testing navigation.
  const onboardingSkip = page.locator("#onboardingSkip");
  if (await onboardingSkip.isVisible()) await onboardingSkip.click();
  await page.locator("#userInput").waitFor({ state: "visible" });

  if (isLocalPreview) {
    await page.locator("#analyticsConsentBanner").waitFor({ state: "visible" });
    const analyticsInitial = await page.evaluate(() => ({
      available: window.COMBINZE_ANALYTICS_AVAILABLE === true,
      choice: localStorage.getItem("combinze_analytics_consent_v1"),
      bannerVisible: !document.getElementById("analyticsConsentBanner")?.hidden,
      bannerText: document.getElementById("analyticsConsentDescription")?.textContent || "",
      config: window.__posthogMockState.config,
      optedIn: window.__posthogMockState.optedIn,
      initCalls: window.__posthogMockState.initCalls,
      sdkLoaded: window.posthog.__loaded,
      events: window.__posthogMockState.events.length,
      captureCalls: Array.from(window.posthog || []).filter(call => Array.isArray(call) && call[0] === "capture").length
    }));
    assert.equal(analyticsInitial.available, true, "The browser test must use the synthetic PostHog configuration.");
    assert.equal(analyticsInitial.choice, null, "A first visit must have no saved analytics choice.");
    assert.equal(analyticsInitial.bannerVisible, true, "The analytics choice must appear after the intro and onboarding overlays.");
    assert.match(analyticsInitial.bannerText, /When you allow optional analytics, your browser loads the PostHog SDK from PostHog's asset host/i,
      "The optional analytics notice must disclose that the SDK asset is fetched only after consent.");
    assert.match(analyticsInitial.bannerText, /page visits, page-exit activity, and a small set of feature-use counts/i,
      "The optional analytics notice must disclose consented page-exit tracking.");
    assert.match(analyticsInitial.bannerText, /PostHog receives your IP address with these requests/i,
      "The optional analytics notice must disclose IP processing after consent.");
    assert.match(analyticsInitial.bannerText, /discard the raw client IP before storing events/i,
      "The optional analytics notice must explain that raw IP is discarded before event storage.");
    assert.match(analyticsInitial.bannerText, /enabled GeoIP transformation may use it first to infer approximate location/i,
      "The optional analytics notice must disclose that the enabled GeoIP transformation may use IP before raw-IP discard.");
    assert.match(analyticsInitial.bannerText, /postal code.*coordinates with an accuracy radius.*timezone/i,
      "The optional analytics notice must disclose the location fields that the current GeoIP transformation may attach.");
    assert.match(analyticsInitial.bannerText, /approximate location/i,
      "The optional analytics notice must disclose possible GeoIP location enrichment.");
    assert.equal(analyticsInitial.initCalls, 0, "PostHog must not initialize before a visitor grants consent.");
    assert.equal(analyticsInitial.sdkLoaded, false, "The PostHog SDK must remain unloaded before a consent choice.");
    assert.equal(analyticsInitial.config, null, "No SDK configuration should exist before a consent choice.");
    assert.equal(analyticsInitial.optedIn, false, "A first-time visitor must remain opted out.");
    assert.equal(analyticsInitial.events, 0, "No analytics event may be sent before a choice.");
    assert.equal(analyticsInitial.captureCalls, 0, "No capture call may be queued before consent.");
    assert.deepEqual(mockedPostHogRequests.map(request => request.pathname), [],
      "No third-party PostHog SDK asset, event, or feature-flag request may occur before consent.");



    await page.locator("#analyticsDenyButton").click();
    await page.locator("#analyticsConsentBanner").waitFor({ state: "hidden" });
    const analyticsDeclined = await page.evaluate(() => ({
      choice: localStorage.getItem("combinze_analytics_consent_v1"),
      optedIn: window.__posthogMockState.optedIn,
      events: window.__posthogMockState.events.length,
      optOutCalls: window.__posthogMockState.optOutCalls,
      initCalls: window.__posthogMockState.initCalls
    }));
    assert.equal(analyticsDeclined.choice, "denied", "No thanks must persist the declined choice.");
    assert.equal(analyticsDeclined.optedIn, false, "Declining must leave analytics off.");
    assert.equal(analyticsDeclined.events, 0, "Declining must not capture events.");
    assert.equal(analyticsDeclined.optOutCalls, 0, "A first-visit denial must not need SDK opt-out calls because the SDK was never loaded.");
    assert.equal(analyticsDeclined.initCalls, 0, "Declining must not initialize the PostHog SDK.");
    assert.equal(mockedPostHogRequests.filter(request => request.pathname === "/static/array.js").length, 0,
      "Declining must not request the third-party PostHog SDK asset.");
    assert.equal(mockedPostHogRequests.some(request => request.pathname === "/flags" || request.pathname === "/e/"), false,
      "An opted-out visitor must not make feature-flag or event requests.");


  }
  assert.equal(await page.locator("#userInput").getAttribute("aria-label"), "Message your squad");

  // On phones, chat metadata/actions live in the sidebar rather than a full-width top row.
  assert.equal(await page.locator("#mobileChatControls").isVisible(), true, "Mobile chat controls should live in the sidebar");
  assert.equal(await page.locator("#mobileRenameChat").isVisible(), true, "Mobile rename action should be available");
  assert.equal(await page.locator("#topbar").count(), 0, "Topbar has no duplicate mobile-only ID");
  const mobileHeaderHeight = await page.locator(".topbar").evaluate(el => el.getBoundingClientRect().height);
  assert.ok(mobileHeaderHeight <= 1, `Mobile topbar should not consume chat height (got ${mobileHeaderHeight}px)`);
  assert.equal(await page.locator("#menuBtn").isVisible(), true, "Floating menu button should remain available");
  await page.locator("#menuBtn").click();
  assert.equal(await page.locator("#app").evaluate(el => el.classList.contains("menu-open")), true, "Menu button should open the sidebar");
  await page.locator("#menuBtn").click();
  assert.equal(await page.locator("#app").evaluate(el => el.classList.contains("menu-open")), false, "Menu button should close the sidebar");

  // The first public beta navigation contains only implemented, usable surfaces.
  for (const view of ["scheduled", "plugins", "remote", "health", "finances", "billing"]) {
    assert.equal(await page.locator('[data-view="' + view + '"]').count(), 0, "Unavailable feature must not appear in beta navigation: " + view);
  }
  assert.equal(await page.locator("#submissionBoostOpen").count(), 0, "Unconnected paid submission boost must not be advertised");
  await page.locator("#menuBtn").click();
  await page.locator('[data-view="settings"]').click();
  await page.locator("#featureTitle").waitFor({ state: "visible" });
  assert.equal(await page.locator("#app").evaluate(el => el.classList.contains("menu-open")), false, "Selecting a workspace feature should close the sidebar");
  assert.equal((await page.locator("#featureTitle").textContent()).trim(), "Settings");
  const settingsText = await page.locator("#featureContent").innerText();
  assert.equal(/Notifications|Voice|still planned/i.test(settingsText), false, "Unconnected notification and voice previews must stay out of Settings");

  if (!isLocalPreview) {
    let analyticsRow = page.locator("#featureContent .feature-row").filter({ hasText: "Optional analytics" });
    assert.equal((await analyticsRow.locator("button").textContent()).trim(), "Turn on",
      "Settings must let a visitor who declined enable analytics later.");
    await analyticsRow.locator("button").click();
    await page.waitForFunction(() =>
      Array.from(window.posthog || []).some(call => Array.isArray(call) && call[0] === "opt_in_capturing")
    );
    await page.waitForFunction(() =>
      Array.from(window.posthog || []).some(call => Array.isArray(call) && call[0] === "capture" && call[1] === "$pageview")
    );
    analyticsRow = page.locator("#featureContent .feature-row").filter({ hasText: "Optional analytics" });
    assert.equal((await analyticsRow.locator("button").textContent()).trim(), "Turn off",
      "Settings must show enabled analytics and allow withdrawal.");
    await analyticsRow.locator("button").click();
    await page.waitForFunction(() => localStorage.getItem("combinze_analytics_consent_v1") === "denied");
    const analyticsCommands = await page.evaluate(() =>
      Array.from(window.posthog || []).filter(Array.isArray).map(call => call[0])
    );
    assert.ok(analyticsCommands.filter(name => name === "opt_out_capturing").length >= 1,
      "Withdrawing consent must explicitly opt out.");
  }
  if (isLocalPreview) {
    let analyticsRow = page.locator("#featureContent .feature-row").filter({ hasText: "Optional analytics" });
    assert.equal(await analyticsRow.getByRole("button", { name: "Turn on" }).count(), 1,
      "Settings must let a visitor who declined enable analytics later");
    await analyticsRow.getByRole("button", { name: "Turn on" }).click();
    await page.waitForFunction(() =>
      window.__posthogMockState.optedIn === true &&
      window.__posthogMockState.initCalls === 1 &&
      window.__posthogMockState.events.some(event => event.name === "$pageview")
    );
    assert.equal(mockedPostHogRequests.filter(request => request.pathname === "/static/array.js").length, 1,
      "The third-party PostHog SDK asset must be requested once, only after explicit opt-in.");
    const enabledAnalyticsConfig = await page.evaluate(() => window.__posthogMockState.config);
    assert.equal(enabledAnalyticsConfig.opt_out_capturing_by_default, true, "The SDK should retain its safe default.");
    assert.equal(enabledAnalyticsConfig.opt_out_persistence_by_default, true, "SDK persistence should start disabled.");
    assert.equal(enabledAnalyticsConfig.enable_recording_console_log, false, "Session Replay console capture must stay disabled.");
    assert.equal(enabledAnalyticsConfig.logs.captureConsoleLogs, false, "Logs console autocapture must stay disabled.");
    assert.equal(enabledAnalyticsConfig.advanced_disable_flags, true, "Feature-flag requests must stay disabled.");
    assert.equal(enabledAnalyticsConfig.capture_pageview, false, "Automatic pageviews must remain disabled.");
    assert.equal(enabledAnalyticsConfig.capture_pageleave, true, "Consent-granted page-exit tracking must remain enabled as disclosed.");
    assert.equal(enabledAnalyticsConfig.capture_performance, false, "Automatic network timing and Web Vitals must remain disabled.");
    const postGrantInitCalls = await page.evaluate(() => window.__posthogMockState.initCalls);
    assert.equal(postGrantInitCalls, 1, "An explicit grant must initialize exactly one SDK instance.");
    const sanitizedUrlProperties = await page.evaluate(() => {
      const beforeSend = window.__posthogMockState.config.before_send;
      const event = {
        event: "$pageview",
        properties: {
          "$current_url": "https://combinze.example/ai-squad/?code=oauth-secret&state=state-secret#access_token=fragment-secret",
          "$initial_current_url": "https://combinze.example/ai-squad/?refresh_token=refresh-secret",
          "$session_entry_url": "https://combinze.example/ai-squad/?access_token=access-secret",
          "$referrer": "https://auth.example.test/callback?code=provider-secret",
          "$initial_referrer": "https://auth.example.test/start?state=initial-secret",
          custom_test_property: "preserved"
        }
      };
      return beforeSend(event).properties;
    });
    for (const key of ["$current_url", "$initial_current_url", "$session_entry_url", "$referrer", "$initial_referrer"]) {
      assert.equal(new URL(sanitizedUrlProperties[key]).search, "", key + " must not retain query parameters.");
      assert.equal(new URL(sanitizedUrlProperties[key]).hash, "", key + " must not retain URL fragments.");
    }
    assert.equal(new URL(sanitizedUrlProperties["$current_url"]).pathname, "/ai-squad/",
      "URL redaction must preserve the useful page path.");
    assert.equal(sanitizedUrlProperties.custom_test_property, "preserved",
      "URL redaction must preserve unrelated reviewed event properties.");
    analyticsRow = page.locator("#featureContent .feature-row").filter({ hasText: "Optional analytics" });
    assert.equal(await analyticsRow.getByRole("button", { name: "Turn off" }).count(), 1,
      "Settings must show the enabled state and allow withdrawal");
    await analyticsRow.getByRole("button", { name: "Turn off" }).click();
    await page.waitForFunction(() =>
      localStorage.getItem("combinze_analytics_consent_v1") === "denied" &&
      window.__posthogMockState.optedIn === false
    );
    const finalConsentCommands = await page.evaluate(() =>
      Array.from(window.posthog || []).filter(Array.isArray).slice(-2).map(call => call[0])
    );
    assert.deepEqual(finalConsentCommands, ["reset", "opt_out_capturing"],
      "Withdrawal must reset the prior identity before persisting the opt-out choice.");
    // Simulate storage becoming read-only after a previous grant. The stale
    // grant must not re-enable analytics during the same session.
    await analyticsRow.getByRole("button", { name: "Turn on" }).click();
    await page.waitForFunction(() => window.__posthogMockState.optedIn === true);
    await page.evaluate(() => {
      const key = "combinze_analytics_consent_v1";
      window.__originalConsentSetItem = Storage.prototype.setItem;
      window.__originalConsentRemoveItem = Storage.prototype.removeItem;
      Storage.prototype.setItem = function (name, value) {
        if (name === key) throw new DOMException("Storage quota exceeded", "QuotaExceededError");
        return window.__originalConsentSetItem.call(this, name, value);
      };
      Storage.prototype.removeItem = function (name) {
        if (name === key) throw new DOMException("Storage is read-only", "SecurityError");
        return window.__originalConsentRemoveItem.call(this, name);
      };
    });
    analyticsRow = page.locator("#featureContent .feature-row").filter({ hasText: "Optional analytics" });
    await analyticsRow.getByRole("button", { name: "Turn off" }).click();
    await page.waitForFunction(() => window.__posthogMockState.optedIn === false);
    analyticsRow = page.locator("#featureContent .feature-row").filter({ hasText: "Optional analytics" });
    await analyticsRow.getByRole("button", { name: "Turn on" }).waitFor({ state: "visible" });
    const storageFailure = await page.evaluate(() => {
      Storage.prototype.setItem = window.__originalConsentSetItem;
      Storage.prototype.removeItem = window.__originalConsentRemoveItem;
      return {
        storedChoice: localStorage.getItem("combinze_analytics_consent_v1"),
        optedIn: window.__posthogMockState.optedIn
      };
    });
    assert.equal(storageFailure.storedChoice, "granted",
      "The test must retain the stale grant when both storage write and removal fail.");
    assert.equal(storageFailure.optedIn, false,
      "An in-memory denial must keep the SDK opted out despite a stale stored grant.");
    await page.evaluate(() => localStorage.removeItem("combinze_analytics_consent_v1"));
    assert.equal(await analyticsRow.getByRole("button", { name: "Turn on" }).count(), 1,
      "Settings must continue to respect the in-memory denial after storage recovery.");
  }
  await page.locator("#featureClose").click();

  // Specialist selection stays collapsed until the user asks for it.
  const specialistButton = page.locator("#specialistTrigger");
  assert.equal(await specialistButton.isVisible(), true, "Choose specialists button should be visible");
  assert.equal(await specialistButton.getAttribute("aria-expanded"), "false", "Specialist panel should start collapsed");
  assert.equal(await page.locator("#agentOptions").isVisible(), false, "Specialist choices should be hidden by default");
  await specialistButton.click();
  assert.equal(await specialistButton.getAttribute("aria-expanded"), "true", "Specialist panel should open on tap");
  assert.equal(await page.locator("#agentOptions").isVisible(), true, "Specialist choices should appear when opened");
  await specialistButton.click();
  assert.equal(await page.locator("#agentOptions").isVisible(), false, "Specialist panel should collapse on second tap");

  // Audit visible workspace descendants, not just document scrollWidth (the
  // phone shell intentionally clips overflow at the body level).
  const workspaceOverflow = await page.evaluate(() => {
    const viewport = document.documentElement.clientWidth;
    return [...document.querySelectorAll("#app *")].flatMap(el => {
      if (el.closest(".sidebar") || el.id === "backdrop") return [];
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) return [];
      if (rect.width === 0 || rect.height === 0) return [];
      return rect.left < -2 || rect.right > viewport + 2
        ? [{tag:el.tagName, id:el.id, className:typeof el.className==="string"?el.className:"", left:Math.round(rect.left), right:Math.round(rect.right), width:Math.round(rect.width)}]
        : [];
    }).slice(0,20);
  });
  assert.deepEqual(workspaceOverflow, [], `Visible chat workspace elements extend beyond the phone viewport: ${JSON.stringify(workspaceOverflow)}`);

  const compactPicker = await page.locator(".agent-picker").evaluate(el => ({
    height: Math.ceil(el.getBoundingClientRect().height),
    width: Math.ceil(el.getBoundingClientRect().width),
    viewport: window.innerWidth,
    chipHeights: [...el.querySelectorAll(".agent-options label,.agent-all")].map(node => Math.ceil(node.getBoundingClientRect().height))
  }));
  assert.ok(compactPicker.width <= compactPicker.viewport + 1, `Specialist picker overflows phone width: ${JSON.stringify(compactPicker)}`);
  assert.ok(compactPicker.height <= 120, `Specialist picker is too tall on phone: ${JSON.stringify(compactPicker)}`);
  assert.ok(compactPicker.chipHeights.every(height => height <= 32), `Specialist controls are not compact: ${JSON.stringify(compactPicker)}`);

  // The composer must be docked even before the first message exists.
  const emptyChatDock = await page.locator(".composer-wrap").evaluate(el => {
    const rect = el.getBoundingClientRect();
    const main = document.querySelector(".main").getBoundingClientRect();
    return {
      position: getComputedStyle(el).position,
      bottomGap: Math.round(main.bottom - rect.bottom),
      viewportBottomGap: Math.round(window.innerHeight - rect.bottom)
    };
  });
  assert.equal(emptyChatDock.position, "absolute", "Phone composer must be anchored to the workspace in an empty chat");
  assert.ok(emptyChatDock.bottomGap <= 2, `Empty-chat composer must sit at workspace bottom: ${JSON.stringify(emptyChatDock)}`);

  // Simulate an existing assistant turn with feedback actions. The scroll area
  // must reserve the measured height of the full dock, not a fixed guess.
  const activeChatClearance = await page.evaluate(async () => {
    const messages = document.getElementById("messages");
    const turn = document.createElement("div");
    turn.className = "turn assistant-turn";
    turn.innerHTML = '<div class="turn-body"><div class="turn-text">Existing chat test message</div><div class="turn-action-row"><button>Helpful</button><button>Not helpful</button></div></div>';
    messages.appendChild(turn);
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const dock = document.querySelector(".composer-wrap");
    return {
      dockHeight: Math.ceil(dock.getBoundingClientRect().height),
      reserved: parseFloat(getComputedStyle(messages).paddingBottom),
      dockTop: Math.round(dock.getBoundingClientRect().top),
      turnBottom: Math.round(turn.getBoundingClientRect().bottom)
    };
  });
  assert.ok(activeChatClearance.reserved >= activeChatClearance.dockHeight + 15,
    `Existing-chat transcript must reserve the complete dock height: ${JSON.stringify(activeChatClearance)}`);

  // Verify a guest can send one message, receive a mocked specialist reply,
// and keep the complete conversation locally without contacting the real Worker.
  await page.locator("#menuBtn").click();
  await page.locator("#newChat").click();
  await page.waitForFunction(() => document.getElementById("chatCount")?.textContent === "1");

  const testPrompt = "Explain the Combinze browser smoke test.";
  await page.locator("#userInput").fill(testPrompt);
  await page.locator("#sendBtn").click();
  await page.locator("#messages .turn.assistant-turn .turn-text")
    .filter({ hasText: MOCK_CHAT_REPLY })
    .waitFor({ state: "visible", timeout: 20000 });
  await page.waitForFunction(() => document.getElementById("sendBtn")?.disabled === false);

  // Verify assistant feedback toggles are stored with the guest conversation.
  const feedbackRow = page.locator("#messages .turn.assistant-turn .turn-action-row").last();
  const feedbackButtons = feedbackRow.locator("button[aria-pressed]");
  assert.equal(await feedbackButtons.count(), 2, "Assistant replies should expose Helpful and Not helpful controls");
  await feedbackButtons.nth(0).click();
  assert.equal(await feedbackButtons.nth(0).getAttribute("aria-pressed"), "true",
    "Choosing Helpful should mark that feedback control as selected");
  assert.equal(await feedbackButtons.nth(1).getAttribute("aria-pressed"), "false",
    "Helpful feedback should clear the Not helpful selection");
  await feedbackButtons.nth(1).click();
  assert.equal(await feedbackButtons.nth(0).getAttribute("aria-pressed"), "false",
    "Changing feedback should clear the previous Helpful selection");
  assert.equal(await feedbackButtons.nth(1).getAttribute("aria-pressed"), "true",
    "Choosing Not helpful should mark that feedback control as selected");
  const feedbackState = await page.evaluate(title => {
    const chats = JSON.parse(localStorage.getItem("combinze_ai_squad_chats_v2") || "[]");
    return chats.find(chat => chat.title === title);
  }, testPrompt);
  assert.equal(feedbackState.messages[1].feedback, "not_helpful",
    "The selected assistant feedback should be persisted in the guest chat");
  assert.equal(mockedChatRequests.length, 1,
    "Changing assistant feedback must not submit another chat request");

  assert.equal(mockedChatRequests.length, 1, "One specialist chat request should be intercepted");
  assert.equal(mockedChatRequests[0].agent, "thinker", "The default single-specialist mode should use Thinker");
  assert.equal(mockedChatRequests[0].message, testPrompt, "The intercepted request should contain the submitted prompt");
  assert.ok(mockedUsageRequests > 0, "Guest usage lookups should also be mocked");

  const guestState = await page.evaluate(() => ({
    guestMode: localStorage.getItem("combinze_guest_mode"),
    chats: JSON.parse(localStorage.getItem("combinze_ai_squad_chats_v2") || "[]")
  }));
  assert.equal(guestState.guestMode, "1", "Guest mode should remain active");
  assert.equal(guestState.chats.length, 1, "The guest chat should be saved locally");
  assert.equal(typeof guestState.chats[0].id, "string", "Saved chat should have an ID");
  assert.equal(guestState.chats[0].title, testPrompt, "The chat title should reflect its first message");
  assert.deepEqual(
    guestState.chats[0].messages.map(message => message.role),
    ["user", "assistant"],
    "The complete user/assistant exchange should be persisted"
  );
  assert.equal(guestState.chats[0].messages[0].content, testPrompt, "The user message should be persisted");
  assert.equal(guestState.chats[0].messages[1].content, MOCK_CHAT_REPLY, "The mocked assistant reply should be persisted");

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("#app").waitFor({ state: "visible", timeout: 15000 });
  await page.waitForFunction(() => document.getElementById("chatCount")?.textContent === "1");
  assert.equal(await page.locator("#chatList .chat-item").count(), 1, "Guest chat should reappear after reload");
  await page.locator("#messages .turn.assistant-turn .turn-text")
    .filter({ hasText: MOCK_CHAT_REPLY })
    .waitFor({ state: "visible", timeout: 15000 });
  const restoredFeedbackButtons = page.locator("#messages .turn.assistant-turn .turn-action-row").last()
    .locator("button[aria-pressed]");
  assert.equal(await restoredFeedbackButtons.nth(0).getAttribute("aria-pressed"), "false",
    "Reload should restore the unselected Helpful state");
  assert.equal(await restoredFeedbackButtons.nth(1).getAttribute("aria-pressed"), "true",
    "Reload should restore the saved Not helpful state");
  assert.equal(mockedChatRequests.length, 1, "Reloading the conversation must not resend a chat request");

  // Exercise the All Four collaboration path, including the peer-review round.
  // All eight specialist calls remain intercepted by the mock Worker route above.
  await page.locator("#menuBtn").click();
  await page.locator("#newChat").click();
  await page.locator("#specialistTrigger").click();
  await page.locator("#selectAllAgents").click();

  const selectedSpecialists = await page.locator("#agentOptions input:checked").evaluateAll(nodes =>
    nodes.map(node => node.value).sort()
  );
  assert.deepEqual(selectedSpecialists, ["builder", "creator", "researcher", "thinker"],
    "All Four should select all four specialists");

  const collaborationPrompt = "Compare four AI workspace design ideas";
  await page.locator("#userInput").fill(collaborationPrompt);
  await page.locator("#sendBtn").click();
  await page.waitForFunction(() => document.getElementById("sendBtn")?.disabled === false, { timeout: 30000 });

  const collaborationRequests = mockedChatRequests.slice(1);
  assert.equal(collaborationRequests.length, 8,
    "All Four should make four first-round requests and four peer-review requests");
  const expectedSpecialists = ["builder", "creator", "researcher", "thinker"];
  assert.deepEqual(collaborationRequests.slice(0, 4).map(request => request.agent).sort(), expectedSpecialists,
    "The first round should call each selected specialist exactly once");
  assert.deepEqual(collaborationRequests.slice(4).map(request => request.agent).sort(), expectedSpecialists,
    "The peer-review round should call each selected specialist exactly once");
  assert.ok(collaborationRequests.slice(4).every(request =>
    typeof request.context === "string" && request.context.includes("team discussion")
  ), "Peer-review requests should identify the shared team discussion context");

  assert.equal(await page.locator("#messages .turn.assistant-turn").count(), 4,
    "The UI should render four separate specialist responses");
  const collaborationState = await page.evaluate(() => {
    const chats = JSON.parse(localStorage.getItem("combinze_ai_squad_chats_v2") || "[]");
    return chats.find(chat => chat.title === "Compare four AI workspace design ideas");
  });
  assert.ok(collaborationState, "The All Four conversation should be saved locally");
  assert.deepEqual(
    collaborationState.messages.map(message => message.role),
    ["user", "assistant", "assistant", "assistant", "assistant"],
    "The collaborative conversation should persist the user message and four specialist replies"
  );
  assert.deepEqual(
    collaborationState.messages.slice(1).map(message => message.agent).sort(),
    expectedSpecialists,
    "Each specialist contribution should retain its author"
  );

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("#app").waitFor({ state: "visible", timeout: 15000 });
  await page.waitForFunction(() => document.getElementById("chatCount")?.textContent === "2");
  const restoredCollaboration = await page.evaluate(() => {
    const chats = JSON.parse(localStorage.getItem("combinze_ai_squad_chats_v2") || "[]");
    return chats.find(chat => chat.title === "Compare four AI workspace design ideas");
  });
  assert.ok(restoredCollaboration, "The All Four chat should remain available after reload");
  assert.equal(restoredCollaboration.messages.filter(message => message.role === "assistant").length, 4,
    "All four specialist replies should survive reload");

  // Verify local chat management through the actual mobile UI.
  // This changes only the isolated guest browser context; no cloud account is used.
  const renamedTitle = "Renamed All Four Discussion";
  await page.locator("#menuBtn").click();
  assert.equal(await page.locator("#app").evaluate(el => el.classList.contains("menu-open")), true,
    "Mobile navigation drawer should open before using its chat controls");
  await page.waitForFunction(() => document.querySelector(".sidebar").getBoundingClientRect().left >= -1,
    null, { timeout: 5000 });
  await page.locator(".sidebar").evaluate(el => { el.scrollTop = 0; });
  const renamePosition = await page.locator("#mobileRenameChat").evaluate(el => {
    const rect = el.getBoundingClientRect();
    return { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right };
  });
  const mobileViewport = page.viewportSize();
  assert.ok(renamePosition.top >= 0 && renamePosition.bottom <= mobileViewport.height &&
    renamePosition.left >= 0 && renamePosition.right <= mobileViewport.width,
    `Mobile Rename control should be inside the open drawer viewport: ${JSON.stringify(renamePosition)}`);
  const renameDialog = page.waitForEvent("dialog").then(async prompt => {
    assert.equal(prompt.type(), "prompt", "Rename action should request a conversation title");
    await prompt.accept(renamedTitle);
  });
  await page.locator("#mobileRenameChat").click();
  await renameDialog;
  await page.waitForFunction(title => {
    const chats = JSON.parse(localStorage.getItem("combinze_ai_squad_chats_v2") || "[]");
    return chats.some(chat => chat.title === title);
  }, renamedTitle);
  assert.equal((await page.locator("#currentTitle").textContent()).trim(), renamedTitle,
    "Renaming should update the current conversation title");

  await page.locator("#chatSearch").fill("Renamed All Four");
  assert.equal(await page.locator("#chatList .chat-item").count(), 1,
    "Conversation search should filter the sidebar to the matching chat");
  assert.equal((await page.locator("#chatList .chat-item .chat-title").first().textContent()).trim(), renamedTitle,
    "Filtered chat result should show the renamed title");
  await page.locator("#chatSearch").fill("");
  assert.equal(await page.locator("#chatList .chat-item").count(), 2,
    "Clearing conversation search should restore both chats");

  await page.locator("#chatList .chat-item").filter({ hasText: testPrompt }).click();
  assert.equal((await page.locator("#currentTitle").textContent()).trim(), testPrompt,
    "Selecting a different conversation should change the active title");
  await page.locator("#messages .turn.assistant-turn .turn-text")
    .filter({ hasText: MOCK_CHAT_REPLY })
    .waitFor({ state: "visible", timeout: 10000 });
  await page.locator("#menuBtn").click();
  await page.waitForFunction(() => document.querySelector(".sidebar").getBoundingClientRect().left >= -1,
    null, { timeout: 5000 });
  await page.locator(".sidebar").evaluate(el => { el.scrollTop = 0; });
  await page.locator("#chatList .chat-item").filter({ hasText: renamedTitle }).click();
  assert.equal((await page.locator("#currentTitle").textContent()).trim(), renamedTitle,
    "The renamed All Four conversation should remain selectable");
  assert.equal(await page.locator("#messages .turn.assistant-turn").count(), 4,
    "Switching back should restore all four specialist responses");

  // Open Image Creator and verify an empty prompt is rejected locally.
  // The existing Worker interception fails closed; a blank prompt must not reach /image.
  await page.locator("#toolsTrigger").click();
  assert.equal(await page.locator("#toolsMenu .tools-coming").count(), 0,
    "Tools must not show stale coming-soon integration teasers");
  assert.equal(await page.locator("#toolsMenu").getByText(/Plugins|Camera|Photos|Files are next/i).count(), 0,
    "Tools should not advertise integrations that are not enabled");
  await page.locator("#createImageTool").waitFor({ state: "visible" });
  await page.locator("#createImageTool").click();
  await page.locator("#imageModal").waitFor({ state: "visible" });
  await page.locator("#imagePrompt").fill("");
  await page.locator("#generateImageBtn").click();
  await page.locator("#imageStatus").filter({ hasText: "Describe the image first." })
    .waitFor({ state: "visible", timeout: 5000 });
  assert.equal(mockedImageRequests, 0,
    "An empty image prompt must be rejected without making a Worker request");
  assert.equal(await page.locator("#imageModal").isVisible(), true,
    "The image dialog should remain open after empty-prompt validation");
  await page.locator("#closeImageModal").click();
  assert.equal(await page.locator("#imageModal").isVisible(), false,
    "The image dialog should close from its close control");

  // Exercise a successful Image Creator response using a fully intercepted mock.
  await page.locator("#toolsTrigger").click();
  await page.locator("#createImageTool").click();
  await page.locator("#imageModal").waitFor({ state: "visible" });
  await page.locator("#imagePrompt").fill(MOCK_IMAGE_PROMPT);
  await page.locator("#generateImageBtn").click();
  await page.locator("#imageModal").waitFor({ state: "hidden", timeout: 10000 });
  const generatedImage = page.locator("#messages img.generated-image").last();
  await generatedImage.waitFor({ state: "visible", timeout: 10000 });
  assert.equal(await generatedImage.getAttribute("alt"), "AI-generated image",
    "The mocked image response should render with an accessible description");
  assert.equal(await generatedImage.getAttribute("src"), MOCK_IMAGE_DATA,
    "The UI should render the image returned by the mocked Worker");
  assert.equal(mockedImageRequests, 1, "One valid image prompt should make one intercepted Worker request");
  assert.deepEqual(mockedImagePrompts, [MOCK_IMAGE_PROMPT],
    "The image request should contain the exact submitted prompt");

  const imageChatState = await page.evaluate(title => {
    const chats = JSON.parse(localStorage.getItem("combinze_ai_squad_chats_v2") || "[]");
    return chats.find(chat => chat.title === title);
  }, renamedTitle);
  assert.ok(imageChatState, "The image should be stored in the active guest conversation");
  const savedImageMessage = imageChatState.messages.at(-1);
  assert.equal(savedImageMessage.agent, "creator", "Generated image message should be attributed to Creator");
  assert.equal(savedImageMessage.content, "Created an image for: " + MOCK_IMAGE_PROMPT,
    "Generated image caption should be persisted");
  assert.equal(savedImageMessage.image, MOCK_IMAGE_DATA, "Generated image data should be persisted locally");

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("#app").waitFor({ state: "visible", timeout: 15000 });
  await page.waitForFunction(() => document.getElementById("chatCount")?.textContent === "2");
  await page.locator("#menuBtn").click();
  await page.waitForFunction(() => document.querySelector(".sidebar").getBoundingClientRect().left >= -1,
    null, { timeout: 5000 });
  await page.locator(".sidebar").evaluate(el => { el.scrollTop = 0; });
  await page.locator("#chatList .chat-item").filter({ hasText: renamedTitle }).click();
  await page.locator("#messages img.generated-image").last().waitFor({ state: "visible", timeout: 10000 });
  assert.equal(await page.locator("#messages img.generated-image").last().getAttribute("src"), MOCK_IMAGE_DATA,
    "The mocked generated image should survive a reload");
  assert.equal(mockedImageRequests, 1, "Reloading a saved image must not resend the image request");

  // A temporary service failure should be retried once, reported clearly, and never persisted as an image.
  const imageStateBeforeFailure = await page.evaluate(title => {
    const chats = JSON.parse(localStorage.getItem("combinze_ai_squad_chats_v2") || "[]");
    const chat = chats.find(item => item.title === title);
    return { messageCount: chat.messages.length, imageCount: chat.messages.filter(message => !!message.image).length };
  }, renamedTitle);
  await page.locator("#toolsTrigger").click();
  await page.locator("#createImageTool").click();
  await page.locator("#imageModal").waitFor({ state: "visible" });
  await page.locator("#imagePrompt").fill(MOCK_IMAGE_FAILURE_PROMPT);
  await page.locator("#generateImageBtn").click();
  await page.locator("#imageStatus")
    .filter({ hasText: "Combinze protection is temporarily unavailable." })
    .waitFor({ state: "visible", timeout: 10000 });
  assert.equal(await page.locator("#imageModal").isVisible(), true,
    "A failed image request should leave the image dialog open for retry");
  assert.equal(await page.locator("#imagePrompt").inputValue(), MOCK_IMAGE_FAILURE_PROMPT,
    "The failed image prompt should remain available for editing or retry");
  assert.equal(await page.locator("#generateImageBtn").isEnabled(), true,
    "The Generate button should be re-enabled after a failed request");
  assert.equal(mockedImageRequests, 3,
    "A temporary 503 should trigger one retry after the original failed image request");
  assert.deepEqual(mockedImagePrompts, [
    MOCK_IMAGE_PROMPT,
    MOCK_IMAGE_FAILURE_PROMPT,
    MOCK_IMAGE_FAILURE_PROMPT
  ], "The retry should repeat only the exact failed image prompt");
  const imageStateAfterFailure = await page.evaluate(title => {
    const chats = JSON.parse(localStorage.getItem("combinze_ai_squad_chats_v2") || "[]");
    const chat = chats.find(item => item.title === title);
    return { messageCount: chat.messages.length, imageCount: chat.messages.filter(message => !!message.image).length };
  }, renamedTitle);
  assert.deepEqual(imageStateAfterFailure, imageStateBeforeFailure,
    "A failed image request must not append a false assistant message or image");
  await page.locator("#closeImageModal").click();
  assert.equal(await page.locator("#imageModal").isVisible(), false,
    "The image dialog should still close normally after a failed request");

  // Verify guest-mode deletion removes only local conversation data.
  // The Supabase conversations endpoint above fails closed for this entire browser run.
  const deleteDialog = page.waitForEvent("dialog").then(async confirmation => {
    assert.equal(confirmation.type(), "confirm", "Deleting a conversation should require confirmation");
    await confirmation.accept();
  });
  await page.locator("#menuBtn").click();
  await page.waitForFunction(() => document.querySelector(".sidebar").getBoundingClientRect().left >= -1,
    null, { timeout: 5000 });
  const deleteControl = page.locator('.delete-chat[aria-label="Delete Renamed All Four Discussion"]');
  await deleteControl.scrollIntoViewIfNeeded();
  await deleteControl.click();
  await deleteDialog;
  await page.waitForFunction(title => {
    const chats = JSON.parse(localStorage.getItem("combinze_ai_squad_chats_v2") || "[]");
    return chats.length === 1 && !chats.some(chat => chat.title === title);
  }, renamedTitle);
  assert.equal(mockedCloudConversationDeleteRequests, 0,
    "Guest-mode deletion must not attempt a Supabase conversation DELETE");
  assert.equal(await page.locator("#chatCount").textContent(), "1",
    "Deleting the active guest conversation should update the visible chat count");
  assert.equal((await page.locator("#currentTitle").textContent()).trim(), testPrompt,
    "Deleting the active chat should activate the remaining conversation");
  const remainingGuestChat = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("combinze_ai_squad_chats_v2") || "[]")
  );
  assert.equal(remainingGuestChat[0].title, testPrompt,
    "Only the remaining guest conversation should be retained locally");
  assert.equal(remainingGuestChat[0].messages.length, 2,
    "Deleting another chat must not alter the remaining transcript");
  await page.locator("#menuBtn").click();
  await page.waitForFunction(() => !document.getElementById("app").classList.contains("menu-open"),
    null, { timeout: 5000 });

  // Verify local attachment selection and removal without sending a message.
  const chatRequestsBeforeAttachments = mockedChatRequests.length;
  const imageRequestsBeforeAttachments = mockedImageRequests;

  const textFileChooser = page.waitForEvent("filechooser");
  await page.locator("#attachFilesBtn").click();
  const textChooser = await textFileChooser;
  await textChooser.setFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Local attachment preview test.")
  });
  const textChip = page.locator("#attachmentPreview .attachment-chip").filter({ hasText: "notes.txt" });
  await textChip.waitFor({ state: "visible", timeout: 5000 });
  assert.equal(await page.locator("#attachmentPreview").isVisible(), true,
    "Selecting a text file should reveal the local attachment preview");
  await textChip.locator("button").click();
  await page.locator("#attachmentPreview").waitFor({ state: "hidden", timeout: 5000 });
  assert.equal(await page.locator("#attachmentPreview .attachment-chip").count(), 0,
    "Removing a text attachment should clear its preview chip");

  const imageFileChooser = page.waitForEvent("filechooser");
  await page.locator("#attachFilesBtn").click();
  const imageChooser = await imageFileChooser;
  await imageChooser.setFiles({
    name: "tiny-preview.gif",
    mimeType: "image/gif",
    buffer: Buffer.from("R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=", "base64")
  });
  const imageChip = page.locator("#attachmentPreview .attachment-chip").filter({ hasText: "tiny-preview.gif" });
  await imageChip.waitFor({ state: "visible", timeout: 5000 });
  assert.ok((await imageChip.locator("img").getAttribute("src")).startsWith("data:image/gif;base64,"),
    "Selecting a GIF should render a local thumbnail preview");
  await imageChip.locator("button").click();
  await page.locator("#attachmentPreview").waitFor({ state: "hidden", timeout: 5000 });
  assert.equal(await page.locator("#attachmentPreview .attachment-chip").count(), 0,
    "Removing an image attachment should clear its preview chip");

  assert.equal(mockedChatRequests.length, chatRequestsBeforeAttachments,
    "Selecting and removing attachments must not submit a chat request");
  assert.equal(mockedImageRequests, imageRequestsBeforeAttachments,
    "Selecting and removing attachments must not submit an image request");

  // Verify guest Squad memory controls save, toggle, edit, and delete only local data.
  // A fail-closed Supabase route above detects and blocks any accidental cloud request.
  await page.locator("#menuBtn").click();
  await page.waitForFunction(() => document.querySelector(".sidebar").getBoundingClientRect().left >= -1,
    null, { timeout: 5000 });
  await page.locator('[data-view="settings"]').click();
  await page.locator("#featureModal").waitFor({ state: "visible" });
  const memorySettingsRow = page.locator("#featureContent .feature-row").filter({ hasText: "Squad memory" });
  await memorySettingsRow.getByRole("button", { name: "Manage" }).click();
  const memoryToggle = page.locator('#featureContent input[type="checkbox"]');
  await memoryToggle.waitFor({ state: "visible" });
  assert.equal(await memoryToggle.isChecked(), true, "Guest Squad memory should start enabled by default");
  await memoryToggle.uncheck();
  assert.equal(await page.locator('#featureContent [role="status"]').textContent(),
    "Memory is off; saved notes are kept but not used in replies.",
    "Disabling Squad memory should explain that saved notes are retained");
  assert.equal(await page.evaluate(() => localStorage.getItem("combinze_squad_memory_enabled_guest")), "0",
    "Disabling Squad memory should persist the guest preference locally");
  await memoryToggle.check();
  assert.equal(await page.evaluate(() => localStorage.getItem("combinze_squad_memory_enabled_guest")), "1",
    "Re-enabling Squad memory should persist the guest preference locally");

  const memoryText = "Prefers clear, step-by-step coding explanations.";
  const editedMemoryText = "Prefers concise, step-by-step coding explanations.";
  const memoryInput = page.locator('#featureContent textarea[placeholder="Add a preference for the Squad to remember…"]');
  await memoryInput.fill(memoryText);
  await page.locator("#featureContent button").filter({ hasText: "Add memory" }).click();
  await page.waitForFunction(text => {
    const items = JSON.parse(localStorage.getItem("combinze_squad_memory_guest") || "[]");
    return items.length === 1 && items[0].text === text;
  }, memoryText);
  assert.equal(await page.locator('#featureContent [role="status"]').textContent(), "Memory saved.",
    "Adding a guest memory should show a saved status");
  const memoryEdit = page.locator("#featureContent .feature-row textarea").first();
  await memoryEdit.fill(editedMemoryText);
  await page.locator("#featureContent .feature-row").getByRole("button", { name: "Save edit" }).click();
  await page.waitForFunction(text => {
    const items = JSON.parse(localStorage.getItem("combinze_squad_memory_guest") || "[]");
    return items.length === 1 && items[0].text === text;
  }, editedMemoryText);
  assert.equal(await page.evaluate(() => localStorage.getItem("combinze_squad_memory_enabled_guest")), "1",
    "Editing a memory should not change the enabled preference");
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("#app").waitFor({ state: "visible", timeout: 15000 });
  const persistedGuestMemory = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("combinze_squad_memory_guest") || "[]")
  );
  assert.equal(persistedGuestMemory.length, 1, "The guest memory should survive a page reload");
  assert.equal(persistedGuestMemory[0].text, editedMemoryText, "The edited guest memory should survive a page reload");

  await page.locator("#menuBtn").click();
  await page.waitForFunction(() => document.querySelector(".sidebar").getBoundingClientRect().left >= -1,
    null, { timeout: 5000 });
  await page.locator('[data-view="settings"]').click();
  await page.locator("#featureModal").waitFor({ state: "visible" });
  await page.locator("#featureContent .feature-row").filter({ hasText: "Squad memory" })
    .getByRole("button", { name: "Manage" }).click();
  assert.equal(await page.locator("#featureContent .feature-row textarea").first().inputValue(), editedMemoryText,
    "The memory manager should render the saved edited note after reload");
  const deleteMemoryDialog = page.waitForEvent("dialog").then(async confirmation => {
    assert.equal(confirmation.type(), "confirm", "Deleting a memory should require confirmation");
    await confirmation.accept();
  });
  await page.locator("#featureContent .feature-row").getByRole("button", { name: "Delete" }).click();
  await deleteMemoryDialog;
  await page.waitForFunction(() =>
    JSON.parse(localStorage.getItem("combinze_squad_memory_guest") || "[]").length === 0
  );
  assert.equal(await page.locator('#featureContent [role="status"]').textContent(), "Memory deleted.",
    "Deleting a guest memory should show a confirmation status");
  assert.equal(mockedCloudMemoryRequests, 0,
    "Guest memory add, edit, and delete must not call the Supabase squad_memories endpoint");

  const bulkMemoryText = "Temporary guest memory for bulk-clear test.";
  await memoryInput.fill(bulkMemoryText);
  await page.locator("#featureContent button").filter({ hasText: "Add memory" }).click();
  await page.waitForFunction(text => {
    const items = JSON.parse(localStorage.getItem("combinze_squad_memory_guest") || "[]");
    return items.some(item => item.text === text);
  }, bulkMemoryText);
  const clearAllMemoriesDialog = page.waitForEvent("dialog").then(async dialog => {
    assert.equal(dialog.type(), "confirm", "Clearing all memories should require confirmation");
    await dialog.accept();
  });
  await page.locator("#featureContent button").filter({ hasText: "Clear all memories" }).click();
  await clearAllMemoriesDialog;
  await page.waitForFunction(() =>
    JSON.parse(localStorage.getItem("combinze_squad_memory_guest") || "[]").length === 0
  );
  assert.equal(await page.locator('#featureContent [role="status"]').textContent(),
    "All saved memories were cleared.", "Bulk-clearing guest memories should report completion");
  assert.equal(mockedCloudMemoryRequests, 0,
    "Guest bulk memory clearing must remain local and never call Supabase");
  await page.locator("#featureClose").click();
  assert.equal(await page.locator("#featureModal").isVisible(), false, "The memory settings modal should close normally");
  assert.equal(await page.locator("#app").evaluate(el => el.classList.contains("menu-open")), false,
    "The sidebar should remain closed after selecting Settings");

  // Validate unsupported and oversized local files are rejected with a useful alert.
  const unexpectedRequestsBeforeValidation = mockedUnexpectedWorkerRequests;
  const unsupportedDialogPromise = page.waitForEvent("dialog").then(async dialog => {
    const result = { type: dialog.type(), message: dialog.message() };
    await dialog.accept();
    return result;
  });
  const unsupportedChooserPromise = page.waitForEvent("filechooser");
  await page.locator("#attachFilesBtn").click();
  const unsupportedChooser = await unsupportedChooserPromise;
  await unsupportedChooser.setFiles({
    name: "unsupported.bmp",
    mimeType: "image/bmp",
    buffer: Buffer.from("not an accepted bitmap attachment")
  });
  const unsupportedDialog = await unsupportedDialogPromise;
  assert.equal(unsupportedDialog.type, "alert", "Unsupported file types should show a validation alert");
  assert.match(unsupportedDialog.message, /use an image, PDF, or text\/code document/i,
    "Unsupported file alert should explain accepted file categories");
  await page.locator("#attachmentPreview").waitFor({ state: "hidden", timeout: 5000 });
  assert.equal(await page.locator("#attachmentPreview .attachment-chip").count(), 0,
    "Unsupported files must not leave a preview chip");

  const oversizedDialogPromise = page.waitForEvent("dialog").then(async dialog => {
    const result = { type: dialog.type(), message: dialog.message() };
    await dialog.accept();
    return result;
  });
  const oversizedChooserPromise = page.waitForEvent("filechooser");
  await page.locator("#attachFilesBtn").click();
  const oversizedChooser = await oversizedChooserPromise;
  await oversizedChooser.setFiles({
    name: "too-large.txt",
    mimeType: "text/plain",
    buffer: Buffer.alloc(2 * 1024 * 1024 + 1, "x")
  });
  const oversizedDialog = await oversizedDialogPromise;
  assert.equal(oversizedDialog.type, "alert", "Files above 2 MB should show a validation alert");
  assert.match(oversizedDialog.message, /2 MB or smaller/i,
    "Oversized-file alert should state the 2 MB limit");
  await page.locator("#attachmentPreview").waitFor({ state: "hidden", timeout: 5000 });
  assert.equal(await page.locator("#attachmentPreview .attachment-chip").count(), 0,
    "Oversized files must not leave a preview chip");

  // Four files are allowed, while a fifth is rejected and leaves existing selections intact.
  const fourFileChooserPromise = page.waitForEvent("filechooser");
  await page.locator("#attachFilesBtn").click();
  const fourFileChooser = await fourFileChooserPromise;
  await fourFileChooser.setFiles([1, 2, 3, 4].map(index => ({
    name: `note-${index}.txt`,
    mimeType: "text/plain",
    buffer: Buffer.from(`Local note ${index}`)
  })));
  await page.waitForFunction(() => document.querySelectorAll("#attachmentPreview .attachment-chip").length === 4,
    null, { timeout: 5000 });
  const fifthFileDialogPromise = page.waitForEvent("dialog").then(async dialog => {
    const result = { type: dialog.type(), message: dialog.message() };
    await dialog.accept();
    return result;
  });
  const fifthFileChooserPromise = page.waitForEvent("filechooser");
  await page.locator("#attachFilesBtn").click();
  const fifthFileChooser = await fifthFileChooserPromise;
  await fifthFileChooser.setFiles({
    name: "note-5.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Fifth local note")
  });
  const fifthFileDialog = await fifthFileDialogPromise;
  assert.equal(fifthFileDialog.type, "alert", "A fifth attachment should trigger the max-files alert");
  assert.match(fifthFileDialog.message, /up to 4 files per message/i,
    "Max-files alert should state the four-file limit");
  assert.equal(await page.locator("#attachmentPreview .attachment-chip").count(), 4,
    "Rejecting a fifth file should preserve the four accepted previews");
  for (let i = 0; i < 4; i++) {
    await page.locator("#attachmentPreview .attachment-chip").first().locator("button").click();
  }
  await page.locator("#attachmentPreview").waitFor({ state: "hidden", timeout: 5000 });
  assert.equal(await page.locator("#attachmentPreview .attachment-chip").count(), 0,
    "Removing all accepted files should clear every preview chip");
  assert.equal(mockedUnexpectedWorkerRequests, unexpectedRequestsBeforeValidation,
    "Local attachment validation must not send any unexpected Worker request");

  // Verify guest Saved Prompts can be added, restored, used without auto-send, and deleted.
  await page.locator("#menuBtn").click();
  await page.waitForFunction(() => document.querySelector(".sidebar").getBoundingClientRect().left >= -1,
    null, { timeout: 5000 });
  await page.locator('[data-view="settings"]').click();
  await page.locator("#featureModal").waitFor({ state: "visible" });
  await page.locator("#featureContent .feature-row").filter({ hasText: "Saved prompts" })
    .getByRole("button", { name: "Open" }).click();
  const savedPromptName = "Browser Smoke Prompt";
  const savedPromptText = "Explain the next step clearly, then give one concise example.";
  await page.locator('#featureContent input[aria-label="Saved prompt name"]').fill(savedPromptName);
  await page.locator('#featureContent textarea[aria-label="Saved prompt text"]').fill(savedPromptText);
  await page.locator("#featureContent button[type=submit]").click();
  await page.waitForFunction(([name,text]) => {
    const prompts = JSON.parse(localStorage.getItem("combinze_saved_prompts_guest") || "[]");
    return prompts.length === 1 && prompts[0].name === name && prompts[0].text === text;
  }, [savedPromptName, savedPromptText]);
  assert.equal(await page.locator('#featureContent [role="status"]').textContent(),
    "Prompt saved on this account or device.",
    "Saving a guest prompt should show a local-save status");

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("#app").waitFor({ state: "visible", timeout: 15000 });
  const restoredSavedPrompt = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("combinze_saved_prompts_guest") || "[]")
  );
  assert.equal(restoredSavedPrompt.length, 1, "The saved prompt should survive reload");
  assert.equal(restoredSavedPrompt[0].text, savedPromptText, "The saved prompt text should survive reload");

  await page.locator("#menuBtn").click();
  await page.waitForFunction(() => document.querySelector(".sidebar").getBoundingClientRect().left >= -1,
    null, { timeout: 5000 });
  await page.locator('[data-view="settings"]').click();
  await page.locator("#featureModal").waitFor({ state: "visible" });
  await page.locator("#featureContent .feature-row").filter({ hasText: "Saved prompts" })
    .getByRole("button", { name: "Open" }).click();
  const savedPromptRow = page.locator("#featureContent .feature-row").filter({ hasText: savedPromptName });
  await savedPromptRow.waitFor({ state: "visible" });
  const chatRequestsBeforeSavedPromptUse = mockedChatRequests.length;
  await savedPromptRow.getByRole("button", { name: "Use" }).click();
  assert.equal(await page.locator("#featureModal").isVisible(), false,
    "Using a saved prompt should close the prompt manager");
  assert.equal(await page.locator("#userInput").inputValue(), savedPromptText,
    "Using a saved prompt should place its text in the composer");
  assert.equal(mockedChatRequests.length, chatRequestsBeforeSavedPromptUse,
    "Using a saved prompt must not submit a chat request automatically");

  await page.locator("#menuBtn").click();
  await page.waitForFunction(() => document.querySelector(".sidebar").getBoundingClientRect().left >= -1,
    null, { timeout: 5000 });
  await page.locator('[data-view="settings"]').click();
  await page.locator("#featureModal").waitFor({ state: "visible" });
  await page.locator("#featureContent .feature-row").filter({ hasText: "Saved prompts" })
    .getByRole("button", { name: "Open" }).click();
  const promptDeleteRow = page.locator("#featureContent .feature-row").filter({ hasText: savedPromptName });
  await promptDeleteRow.getByRole("button", { name: "Delete" }).click();
  await page.waitForFunction(() =>
    JSON.parse(localStorage.getItem("combinze_saved_prompts_guest") || "[]").length === 0
  );
  assert.equal(await page.locator('#featureContent [role="status"]').textContent(), "Prompt deleted.",
    "Deleting a guest saved prompt should show a confirmation status");
  await page.locator("#featureClose").click();
  assert.equal(await page.locator("#featureModal").isVisible(), false, "The Saved Prompts modal should close normally");
  assert.equal(await page.locator("#app").evaluate(el => el.classList.contains("menu-open")), false,
    "Closing the Saved Prompts modal should leave the sidebar closed");
  await page.locator("#userInput").fill("");
  assert.equal(mockedChatRequests.length, chatRequestsBeforeSavedPromptUse,
    "Clearing the composer after using a prompt must not make a chat request");

  // Verify guest Projects support create, rename, persistence, and delete without cloud sync.
  await page.locator("#menuBtn").click();
  await page.waitForFunction(() => document.querySelector(".sidebar").getBoundingClientRect().left >= -1,
    null, { timeout: 5000 });
  await page.locator('[data-view="projects"]').click();
  await page.locator("#featureModal").waitFor({ state: "visible" });
  const initialCloudProjectRequests = mockedCloudProjectRequests;
  const projectName = "Browser Smoke Project";
  const renamedProjectName = "Browser Smoke Project Updated";
  await page.locator("#projectNameInput").fill(projectName);
  await page.locator("#featureContent button").filter({ hasText: "Create project" }).click();
  await page.waitForFunction(name => {
    const projects = JSON.parse(localStorage.getItem("combinze_projects") || "[]");
    return projects.length === 1 && projects[0].name === name;
  }, projectName);
  assert.equal(await page.locator("#featureContent .feature-row").filter({ hasText: projectName }).count(), 1,
    "Creating a guest project should render it in the project list");

  const renameProjectDialog = page.waitForEvent("dialog").then(async prompt => {
    assert.equal(prompt.type(), "prompt", "Renaming a project should request a new name");
    await prompt.accept(renamedProjectName);
  });
  await page.locator("#featureContent .feature-row").filter({ hasText: projectName })
    .getByRole("button", { name: "Rename" }).click();
  await renameProjectDialog;
  await page.waitForFunction(name => {
    const projects = JSON.parse(localStorage.getItem("combinze_projects") || "[]");
    return projects.length === 1 && projects[0].name === name;
  }, renamedProjectName);
  assert.equal(await page.locator("#featureContent .feature-row").filter({ hasText: renamedProjectName }).count(), 1,
    "Renaming a guest project should update the project list");

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("#app").waitFor({ state: "visible", timeout: 15000 });
  const restoredProjects = await page.evaluate(() => JSON.parse(localStorage.getItem("combinze_projects") || "[]"));
  assert.equal(restoredProjects.length, 1, "The guest project should survive reload");
  assert.equal(restoredProjects[0].name, renamedProjectName, "The renamed guest project should survive reload");

  await page.locator("#menuBtn").click();
  await page.waitForFunction(() => document.querySelector(".sidebar").getBoundingClientRect().left >= -1,
    null, { timeout: 5000 });
  await page.locator('[data-view="projects"]').click();
  await page.locator("#featureModal").waitFor({ state: "visible" });
  const deleteProjectDialog = page.waitForEvent("dialog").then(async confirmation => {
    assert.equal(confirmation.type(), "confirm", "Deleting a project should require confirmation");
    await confirmation.accept();
  });
  await page.locator("#featureContent .feature-row").filter({ hasText: renamedProjectName })
    .getByRole("button", { name: "Delete" }).click();
  await deleteProjectDialog;
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("combinze_projects") || "[]").length === 0);
  assert.equal(mockedCloudProjectRequests, initialCloudProjectRequests,
    "Guest project create, rename, and delete must not contact the Supabase projects endpoint");
  assert.equal(await page.locator("#featureContent .feature-note").filter({ hasText: "Your projects will appear here." }).count(), 1,
    "Deleting the only guest project should return the empty project state");

  await page.locator("#featureClose").click();
  assert.equal(await page.locator("#app").evaluate(el => el.classList.contains("menu-open")), false,
    "Closing the Projects modal should leave the sidebar closed");

  // Send a guest message with text + image attachments through the mocked Worker.
  const attachmentPrompt = "Summarize these attached test files.";
  const attachmentContent = "Local attachment send payload.";
  const attachmentImageData = "data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=";
  const chatRequestsBeforeSend = mockedChatRequests.length;
  const assistantRepliesBeforeSend = await page.locator("#messages .turn.assistant-turn .turn-text")
    .filter({ hasText: MOCK_CHAT_REPLY }).count();
  const textAttachmentChooserPromise = page.waitForEvent("filechooser");
  await page.locator("#attachFilesBtn").click();
  const textAttachmentChooser = await textAttachmentChooserPromise;
  await textAttachmentChooser.setFiles([
    {
      name: "brief.txt",
      mimeType: "text/plain",
      buffer: Buffer.from(attachmentContent)
    },
    {
      name: "pixel.gif",
      mimeType: "image/gif",
      buffer: Buffer.from(attachmentImageData.split(",")[1], "base64")
    }
  ]);
  await page.waitForFunction(() => document.querySelectorAll("#attachmentPreview .attachment-chip").length === 2,
    null, { timeout: 5000 });
  await page.locator("#userInput").fill(attachmentPrompt);
  await page.locator("#sendBtn").click();
  await page.locator("#messages .turn.assistant-turn .turn-text")
    .filter({ hasText: MOCK_CHAT_REPLY })
    .nth(assistantRepliesBeforeSend)
    .waitFor({ state: "visible", timeout: 20000 });
  await page.waitForFunction(() => document.getElementById("sendBtn")?.disabled === false);
  assert.equal(await page.locator("#attachmentPreview").isVisible(), false,
    "Sending a message should clear the selected attachment preview");
  assert.equal(await page.locator("#attachmentPreview .attachment-chip").count(), 0,
    "Sent attachments should no longer remain in the composer");

  assert.equal(mockedChatRequests.length, chatRequestsBeforeSend + 1,
    "Sending one message with attachments should make one intercepted chat request");
  const attachmentRequest = mockedChatRequests.at(-1);
  assert.equal(attachmentRequest.agent, "thinker", "The attachment request should use the selected Thinker specialist");
  assert.equal(attachmentRequest.message, attachmentPrompt, "The attachment request should include the typed prompt");
  assert.deepEqual(attachmentRequest.attachments, [
    {
      name: "brief.txt",
      type: "text/plain",
      data: attachmentContent,
      kind: "text"
    },
    {
      name: "pixel.gif",
      type: "image/gif",
      data: attachmentImageData,
      kind: "image"
    }
  ], "The mocked Worker request should contain both prepared attachment payloads");

  const attachmentChat = await page.evaluate(title => {
    const chats = JSON.parse(localStorage.getItem("combinze_ai_squad_chats_v2") || "[]");
    return chats.find(chat => chat.title === title);
  }, testPrompt);
  assert.ok(attachmentChat, "The guest conversation should remain locally persisted");
  const savedAttachmentMessage = attachmentChat.messages.find(message =>
    message.role === "user" && message.content === attachmentPrompt
  );
  assert.ok(savedAttachmentMessage, "The attachment prompt should be saved as a user message");
  assert.deepEqual(savedAttachmentMessage.attachments, [
    { name: "brief.txt", type: "text/plain", size: Buffer.byteLength(attachmentContent) },
    { name: "pixel.gif", type: "image/gif", size: Buffer.from(attachmentImageData.split(",")[1], "base64").length }
  ], "The local conversation should persist attachment metadata without raw file contents");
  assert.equal(JSON.stringify(savedAttachmentMessage).includes(attachmentContent), false,
    "Raw text attachment contents should not be stored in the guest transcript");

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("#app").waitFor({ state: "visible", timeout: 15000 });
  await page.waitForFunction(() => document.getElementById("chatCount")?.textContent === "1");
  const restoredAttachmentTurn = page.locator("#messages .turn.user-turn")
    .filter({ hasText: attachmentPrompt });
  await restoredAttachmentTurn.waitFor({ state: "visible", timeout: 10000 });
  const restoredAttachments = restoredAttachmentTurn.locator(".turn-attachments .turn-attachment-file");
  assert.equal(await restoredAttachments.filter({ hasText: "brief.txt" }).count(), 1,
    "The restored guest transcript should render the text attachment name exactly once");
  assert.equal(await restoredAttachments.filter({ hasText: "pixel.gif" }).count(), 1,
    "The restored guest transcript should render the image attachment name exactly once");
  assert.equal(await restoredAttachments.count(), 2,
    "Both attachment names should be visible exactly once after reload");
  assert.equal(mockedChatRequests.length, chatRequestsBeforeSend + 1,
    "Reloading a saved attachment message must not resend the chat request");

  // Verify Shift+Enter inserts a newline and Enter submits the message.
  const keyboardPrompt = "First keyboard line\nSecond keyboard line";
  const keyboardRequestsBefore = mockedChatRequests.length;
  const assistantTurnsBeforeKeyboard = await page.locator("#messages .turn.assistant-turn").count();
  await page.locator("#userInput").fill("First keyboard line");
  await page.locator("#userInput").press("Shift+Enter");
  await page.locator("#userInput").type("Second keyboard line");
  assert.equal(await page.locator("#userInput").inputValue(), keyboardPrompt,
    "Shift+Enter should insert a newline without sending the message");
  assert.equal(mockedChatRequests.length, keyboardRequestsBefore,
    "Shift+Enter must not submit a chat request");
  await page.locator("#userInput").press("Enter");
  await page.waitForFunction(({ count, reply }) => {
    const rows = document.querySelectorAll("#messages .turn.assistant-turn");
    return rows.length > count && [...rows].some(row =>
      row.querySelector(".turn-text")?.textContent.includes(reply)
    );
  }, { count: assistantTurnsBeforeKeyboard, reply: MOCK_CHAT_REPLY }, { timeout: 20000 });
  await page.waitForFunction(() => document.getElementById("sendBtn")?.disabled === false);
  assert.equal(mockedChatRequests.length, keyboardRequestsBefore + 1,
    "Enter should submit exactly one chat request");
  assert.equal(mockedChatRequests.at(-1).message, keyboardPrompt,
    "The Enter-submitted request should preserve the multiline prompt exactly");
  const keyboardChat = await page.evaluate(title => {
    const chats = JSON.parse(localStorage.getItem("combinze_ai_squad_chats_v2") || "[]");
    return chats.find(chat => chat.title === title);
  }, testPrompt);
  assert.ok(keyboardChat, "Keyboard-submitted message should remain in the guest conversation");
  assert.ok(keyboardChat.messages.some(message =>
    message.role === "user" && message.content === keyboardPrompt
  ), "The full multiline user message should be persisted");

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("#app").waitFor({ state: "visible", timeout: 15000 });
  const restoredKeyboardMessage = page.locator("#messages .turn.user-turn .turn-text")
    .filter({ hasText: "First keyboard line" });
  await restoredKeyboardMessage.waitFor({ state: "visible", timeout: 10000 });
  const restoredKeyboardText = await restoredKeyboardMessage.last().innerText();
  assert.equal(restoredKeyboardText.replace(/\n{2,}/g, "\n"), keyboardPrompt,
    "The multiline prompt should survive reload apart from intentional paragraph spacing");
  assert.equal(mockedChatRequests.length, keyboardRequestsBefore + 1,
    "Reloading the keyboard-submitted message must not resend the request");

  // Verify the combined guest export includes useful records but excludes binary payloads.
  const imageRequestsBeforeExportFixture = mockedImageRequests;
  await page.locator("#toolsTrigger").click();
  await page.locator("#createImageTool").click();
  await page.locator("#imageModal").waitFor({ state: "visible" });
  await page.locator("#imagePrompt").fill(MOCK_IMAGE_PROMPT);
  await page.locator("#generateImageBtn").click();
  await page.locator("#imageModal").waitFor({ state: "hidden", timeout: 10000 });
  await page.locator("#messages img.generated-image").last().waitFor({ state: "visible", timeout: 10000 });
  assert.equal(mockedImageRequests, imageRequestsBeforeExportFixture + 1,
    "Creating the export fixture image should make one intercepted image request");

  const localExportFixture = await page.evaluate(title => {
    const chats = JSON.parse(localStorage.getItem("combinze_ai_squad_chats_v2") || "[]");
    const chat = chats.find(item => item.title === title);
    const imageMessage = chat?.messages.find(message => message.content === "Created an image for: " + "A blue test flower");
    return {
      imageValue: imageMessage?.image,
      attachments: chat?.messages.find(message => message.content === "Summarize these attached test files.")?.attachments
    };
  }, testPrompt);
  assert.equal(localExportFixture.imageValue, MOCK_IMAGE_DATA,
    "The current guest conversation should contain the generated-image fixture before export");
  assert.deepEqual(localExportFixture.attachments, [
    { name: "brief.txt", type: "text/plain", size: Buffer.byteLength("Local attachment send payload.") },
    { name: "pixel.gif", type: "image/gif", size: Buffer.from("R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=", "base64").length }
  ], "The local attachment fixture should contain metadata only");

  await page.locator("#menuBtn").click();
  await page.waitForFunction(() => document.querySelector(".sidebar").getBoundingClientRect().left >= -1,
    null, { timeout: 5000 });
  await page.locator('[data-view="projects"]').click();
  await page.locator("#featureModal").waitFor({ state: "visible" });
  const exportProjectName = "Guest Export Project";
  await page.locator("#projectNameInput").fill(exportProjectName);
  await page.locator("#featureContent button").filter({ hasText: "Create project" }).click();
  await page.waitForFunction(name =>
    JSON.parse(localStorage.getItem("combinze_projects") || "[]").some(project => project.name === name),
    exportProjectName);
  await page.locator("#featureClose").click();
  assert.equal(await page.locator("#app").evaluate(el => el.classList.contains("menu-open")), false,
    "Closing the export project modal should leave the sidebar closed");

  await page.locator("#menuBtn").click();
  await page.waitForFunction(() => document.querySelector(".sidebar").getBoundingClientRect().left >= -1,
    null, { timeout: 5000 });
  const exportDownloadPromise = page.waitForEvent("download");
  assert.equal((await page.locator("#mobileExportAllData").textContent()).trim(), "Export loaded chats & projects",
    "The mobile action must not imply that it exports all account data.");
  assert.match(await page.locator("#mobileExportAllData").getAttribute("title"), /not a complete account export/i,
    "The export action must disclose that its browser-workspace scope is limited.");
  await page.locator("#mobileExportAllData").scrollIntoViewIfNeeded();
  await page.locator("#mobileExportAllData").click();
  const exportDownload = await exportDownloadPromise;
  assert.match(exportDownload.suggestedFilename(),
    /^combinze-data-export-\d{4}-\d{2}-\d{2}\.json$/,
    "The combined export should download a dated JSON file");
  const exportStream = await exportDownload.createReadStream();
  assert.ok(exportStream, "The combined export download should expose its file stream");
  const exportChunks = [];
  for await (const chunk of exportStream) exportChunks.push(chunk);
  const exportBytes = Buffer.concat(exportChunks);
  const exportedText = exportBytes.toString("utf8");
  const exportedData = JSON.parse(exportedText);
  assert.equal(exportedData.app, "Combinze", "The export should identify the Combinze app");
  assert.equal(exportedData.schemaVersion, 1, "The export should declare its schema version");
  assert.equal(exportedData.exportScope, "loaded-browser-workspace", "The export should identify its limited browser-workspace scope.");
  assert.ok(Array.isArray(exportedData.conversations), "The export should include a conversations array");
  assert.ok(exportedData.projects.some(project => project.name === exportProjectName),
    "The export should include the guest project record");
  const exportedChat = exportedData.conversations.find(chat => chat.title === testPrompt);
  assert.ok(exportedChat, "The export should include the guest conversation");
  const exportedAttachmentMessage = exportedChat.messages.find(message => message.content === "Summarize these attached test files.");
  assert.deepEqual(exportedAttachmentMessage.attachments, localExportFixture.attachments,
    "The export should preserve attachment names, MIME types, and sizes");
  const exportedImageMessage = exportedChat.messages.find(message =>
    message.content === "Created an image for: " + MOCK_IMAGE_PROMPT
  );
  assert.ok(exportedImageMessage, "The export should preserve the generated-image message text");
  assert.equal(Object.hasOwn(exportedImageMessage, "image"), false,
    "The combined export must omit generated image binary data");
  assert.equal(exportedText.includes(MOCK_IMAGE_DATA), false,
    "The export must not contain the generated image data URI");
  assert.equal(exportedText.includes("Local attachment send payload."), false,
    "The export must not contain raw text attachment contents");
  assert.equal(exportedText.includes("attachmentData"), false,
    "The export must not contain raw attachmentData fields");
  assert.ok(exportedData.note.includes("currently loaded in this browser workspace"),
    "The export should disclose that it contains currently loaded browser-workspace records.");
  assert.ok(exportedData.note.includes("not a comprehensive export of account"),
    "The export should not imply that it includes all account/provider data.");
  assert.ok(exportedData.note.includes("image and file attachment contents are excluded"),
    "The export should explain that attachment contents are omitted.");
  await page.locator("#menuBtn").click();
  await page.waitForFunction(() => !document.getElementById("app").classList.contains("menu-open"),
    null, { timeout: 5000 });

  // Verify Clear messages is cancellable and preserves the conversation record.
  const chatRequestsBeforeClear = mockedChatRequests.length;
  const cloudDeletesBeforeClear = mockedCloudConversationDeleteRequests;
  const chatBeforeClear = await page.evaluate(title => {
    const chats = JSON.parse(localStorage.getItem("combinze_ai_squad_chats_v2") || "[]");
    const chat = chats.find(item => item.title === title);
    return chat ? { id: chat.id, title: chat.title, messageCount: chat.messages.length } : null;
  }, testPrompt);
  assert.ok(chatBeforeClear && chatBeforeClear.messageCount > 0,
    "The guest conversation should contain messages before using Clear messages");

  await page.locator("#menuBtn").click();
  await page.waitForFunction(() => document.querySelector(".sidebar").getBoundingClientRect().left >= -1,
    null, { timeout: 5000 });
  const cancelClearDialog = page.waitForEvent("dialog").then(async confirmation => {
    assert.equal(confirmation.type(), "confirm", "Clear messages should require confirmation");
    await confirmation.dismiss();
  });
  await page.locator("#mobileClearChat").click();
  await cancelClearDialog;
  const chatAfterCancel = await page.evaluate(title => {
    const chats = JSON.parse(localStorage.getItem("combinze_ai_squad_chats_v2") || "[]");
    const chat = chats.find(item => item.title === title);
    return chat ? { id: chat.id, title: chat.title, messageCount: chat.messages.length } : null;
  }, testPrompt);
  assert.deepEqual(chatAfterCancel, chatBeforeClear,
    "Dismissing Clear messages should preserve the title and all existing messages");

  const confirmClearDialog = page.waitForEvent("dialog").then(async confirmation => {
    assert.equal(confirmation.type(), "confirm", "Clear messages should require confirmation");
    await confirmation.accept();
  });
  await page.locator("#mobileClearChat").click();
  await confirmClearDialog;
  await page.waitForFunction(() => {
    const chats = JSON.parse(localStorage.getItem("combinze_ai_squad_chats_v2") || "[]");
    return chats.length === 1 && chats[0].title === "New chat" && chats[0].messages.length === 0;
  });
  assert.equal(await page.locator("#chatCount").textContent(), "1",
    "Clearing messages should keep the conversation in the sidebar");
  assert.equal((await page.locator("#currentTitle").textContent()).trim(), "New chat",
    "Clearing messages should reset the visible conversation title");
  assert.equal(await page.locator("#messages .turn").count(), 0,
    "Clearing messages should remove the transcript turns");
  assert.equal(await page.locator("#chatList .chat-item").count(), 1,
    "Clearing messages should retain one empty conversation record");
  assert.equal(mockedChatRequests.length, chatRequestsBeforeClear,
    "Clearing messages must not submit another chat request");
  assert.equal(mockedCloudConversationDeleteRequests, cloudDeletesBeforeClear,
    "Guest Clear messages must not issue a cloud conversation DELETE");

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("#app").waitFor({ state: "visible", timeout: 15000 });
  await page.waitForFunction(() => document.getElementById("chatCount")?.textContent === "1");
  const clearedChatAfterReload = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("combinze_ai_squad_chats_v2") || "[]")
  );
  assert.equal(clearedChatAfterReload.length, 1,
    "Reload should retain the cleared conversation record");
  assert.equal(clearedChatAfterReload[0].id, chatBeforeClear.id,
    "Reload should preserve the same conversation ID after clearing messages");
  assert.equal(clearedChatAfterReload[0].title, "New chat",
    "Reload should preserve the reset conversation title");
  assert.equal(clearedChatAfterReload[0].messages.length, 0,
    "Reload should preserve the empty transcript");
  assert.equal(mockedChatRequests.length, chatRequestsBeforeClear,
    "Reloading a cleared conversation must not resend a chat request");
  assert.equal(mockedCloudConversationDeleteRequests, cloudDeletesBeforeClear,
    "Reloading a cleared guest conversation must not issue a cloud delete");

  // Verify guest backup import cancellation, supported JSON restore, and cloud isolation.
  await page.locator("#menuBtn").click();
  await page.waitForFunction(() => document.querySelector(".sidebar").getBoundingClientRect().left >= -1,
    null, { timeout: 5000 });
  await page.locator('[data-view="settings"]').click();
  await page.locator("#featureModal").waitFor({ state: "visible" });
  await page.locator("#featureContent .feature-row").filter({ hasText: "Data controls" })
    .getByRole("button", { name: "Open" }).click();
  const backupInput = page.locator('#featureContent input[aria-label="Choose a Combinze backup JSON file"]');
  await backupInput.waitFor({ state: "visible" });

  const backupFixture = {
    app: "Combinze",
    schemaVersion: 1,
    exportedAt: "2026-12-19T00:00:00.000Z",
    conversations: [{
      title: "Imported Browser Backup",
      agent: "thinker",
      messages: [
        {
          role: "user",
          content: "Imported question",
          image: "data:image/gif;base64,SHOULD_NOT_BE_IMPORTED",
          attachmentData: "RAW_ATTACHMENT_PAYLOAD_SHOULD_NOT_BE_IMPORTED",
          attachments: [{
            name: "backup.txt",
            type: "text/plain",
            size: 12,
            data: "RAW_NESTED_ATTACHMENT_DATA_SHOULD_NOT_BE_IMPORTED"
          }]
        },
        { role: "assistant", content: "Imported answer" }
      ]
    }],
    projects: [{
      name: "Imported Browser Project",
      description: "Synthetic backup project"
    }]
  };
  const backupFile = {
    name: "combinze-browser-backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(backupFixture))
  };
  const chatsBeforeImport = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("combinze_ai_squad_chats_v2") || "[]")
  );
  const projectsBeforeImport = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("combinze_projects") || "[]")
  );
  const requestsBeforeImport = mockedChatRequests.length;
  const cloudDeletesBeforeImport = mockedCloudConversationDeleteRequests;
  const cloudProjectsBeforeImport = mockedCloudProjectRequests;
  const unexpectedRequestsBeforeImport = mockedUnexpectedWorkerRequests;

  // Malformed JSON must show a useful error and preserve all local guest data.
  await backupInput.setInputFiles({
    name: "malformed-backup.json",
    mimeType: "application/json",
    buffer: Buffer.from('{"app":"Combinze","schemaVersion":1,"conversations": [}')
  });
  await page.waitForFunction(() =>
    document.querySelector('#featureContent [role="status"]')?.textContent === "This backup file is not valid JSON."
  );
  assert.deepEqual(await page.evaluate(() =>
    JSON.parse(localStorage.getItem("combinze_ai_squad_chats_v2") || "[]")
  ), chatsBeforeImport, "Rejecting malformed JSON must preserve existing conversations");
  assert.deepEqual(await page.evaluate(() =>
    JSON.parse(localStorage.getItem("combinze_projects") || "[]")
  ), projectsBeforeImport, "Rejecting malformed JSON must preserve existing projects");

  // Unsupported backup schemas and files larger than 5 MB must fail without changing local data.
  const unsupportedBackup = {
    name: "unsupported-backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ product: "Unrelated App", chats: [] }))
  };
  await backupInput.setInputFiles(unsupportedBackup);
  await page.waitForFunction(() =>
    document.querySelector('#featureContent [role="status"]')?.textContent === "This file is not a supported Combinze backup."
  );
  assert.deepEqual(await page.evaluate(() =>
    JSON.parse(localStorage.getItem("combinze_ai_squad_chats_v2") || "[]")
  ), chatsBeforeImport, "Rejecting an unsupported backup must preserve existing conversations");
  assert.deepEqual(await page.evaluate(() =>
    JSON.parse(localStorage.getItem("combinze_projects") || "[]")
  ), projectsBeforeImport, "Rejecting an unsupported backup must preserve existing projects");

  const emptyBackup = {
    name: "empty-backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({
      app: "Combinze", schemaVersion: 1, conversations: [], projects: []
    }))
  };
  await backupInput.setInputFiles(emptyBackup);
  await page.waitForFunction(() =>
    document.querySelector('#featureContent [role="status"]')?.textContent === "No valid conversations or projects were found in this backup."
  );
  assert.deepEqual(await page.evaluate(() =>
    JSON.parse(localStorage.getItem("combinze_ai_squad_chats_v2") || "[]")
  ), chatsBeforeImport, "Rejecting an empty backup must preserve existing conversations");
  assert.deepEqual(await page.evaluate(() =>
    JSON.parse(localStorage.getItem("combinze_projects") || "[]")
  ), projectsBeforeImport, "Rejecting an empty backup must preserve existing projects");

  const oversizedBackup = {
    name: "oversized-backup.json",
    mimeType: "application/json",
    buffer: Buffer.alloc(5 * 1024 * 1024 + 1, 0x78)
  };
  await backupInput.setInputFiles(oversizedBackup);
  await page.waitForFunction(() =>
    document.querySelector('#featureContent [role="status"]')?.textContent === "Backup files must be 5 MB or smaller."
  );
  assert.deepEqual(await page.evaluate(() =>
    JSON.parse(localStorage.getItem("combinze_ai_squad_chats_v2") || "[]")
  ), chatsBeforeImport, "Rejecting an oversized backup must preserve existing conversations");
  assert.deepEqual(await page.evaluate(() =>
    JSON.parse(localStorage.getItem("combinze_projects") || "[]")
  ), projectsBeforeImport, "Rejecting an oversized backup must preserve existing projects");
  assert.equal(mockedChatRequests.length, requestsBeforeImport,
    "Rejected backup files must not submit chat requests");
  assert.equal(mockedCloudProjectRequests, cloudProjectsBeforeImport,
    "Rejected guest backup files must not contact the projects cloud endpoint");
  assert.equal(mockedUnexpectedWorkerRequests, unexpectedRequestsBeforeImport,
    "Rejected backup files must not make unexpected Worker requests");

  const cancelImportDialog = page.waitForEvent("dialog").then(async dialog => {
    assert.equal(dialog.type(), "confirm", "Importing a backup should require confirmation");
    assert.match(dialog.message(), /Import 1 conversation\(s\) and 1 project\(s\)/,
      "The import confirmation should state the number of records");
    await dialog.dismiss();
  });
  await backupInput.setInputFiles(backupFile);
  await cancelImportDialog;
  await page.waitForFunction(() =>
    document.querySelector('#featureContent [role="status"]')?.textContent === "Import cancelled."
  );
  assert.deepEqual(await page.evaluate(() =>
    JSON.parse(localStorage.getItem("combinze_ai_squad_chats_v2") || "[]")
  ), chatsBeforeImport, "Cancelling backup import should preserve existing conversations");
  assert.deepEqual(await page.evaluate(() =>
    JSON.parse(localStorage.getItem("combinze_projects") || "[]")
  ), projectsBeforeImport, "Cancelling backup import should preserve existing projects");

  const acceptImportDialog = page.waitForEvent("dialog").then(async dialog => {
    assert.equal(dialog.type(), "confirm", "Retrying backup import should require confirmation");
    await dialog.accept();
  });
  await backupInput.setInputFiles(backupFile);
  await acceptImportDialog;
  await page.waitForFunction(() =>
    document.querySelector('#featureContent [role="status"]')?.textContent === "Imported 1 conversation(s) and 1 project(s)."
  );

  const importedChatState = await page.evaluate(title => {
    const chats = JSON.parse(localStorage.getItem("combinze_ai_squad_chats_v2") || "[]");
    return chats.find(chat => chat.title === title);
  }, "Imported Browser Backup");
  assert.ok(importedChatState, "A supported Combinze backup should restore its guest conversation");
  assert.equal(importedChatState.messages.length, 2, "Both imported messages should be restored");
  assert.deepEqual(importedChatState.messages[0].attachments, [
    { name: "backup.txt", type: "text/plain", size: 12 }
  ], "Imported attachment metadata should be retained without raw attachment data");
  assert.equal(Object.hasOwn(importedChatState.messages[0], "image"), false,
    "Import must omit generated image data");
  assert.equal(Object.hasOwn(importedChatState.messages[0], "attachmentData"), false,
    "Import must omit top-level attachmentData");
  assert.equal(JSON.stringify(importedChatState).includes("SHOULD_NOT_BE_IMPORTED"), false,
    "Import must not retain generated image payloads");
  assert.equal(JSON.stringify(importedChatState).includes("RAW_"), false,
    "Import must not retain raw attachment payloads");

  const importedProjectState = await page.evaluate(name =>
    JSON.parse(localStorage.getItem("combinze_projects") || "[]").find(project => project.name === name),
    "Imported Browser Project"
  );
  assert.ok(importedProjectState, "The supported backup should restore the guest project");
  assert.equal(importedProjectState.description, "Synthetic backup project",
    "The imported project description should be preserved");
  assert.equal(mockedChatRequests.length, requestsBeforeImport,
    "Import must not submit a chat request");
  assert.equal(mockedCloudConversationDeleteRequests, cloudDeletesBeforeImport,
    "Guest backup import must not issue a cloud conversation DELETE");
  assert.equal(mockedCloudProjectRequests, cloudProjectsBeforeImport,
    "Guest backup import must not call the Supabase projects endpoint");
  assert.equal(mockedUnexpectedWorkerRequests, unexpectedRequestsBeforeImport,
    "Guest backup import must not make an unexpected Worker request");

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("#app").waitFor({ state: "visible", timeout: 15000 });
  const importedAfterReload = await page.evaluate(() => ({
    chats: JSON.parse(localStorage.getItem("combinze_ai_squad_chats_v2") || "[]"),
    projects: JSON.parse(localStorage.getItem("combinze_projects") || "[]")
  }));
  const restoredImportedChat = importedAfterReload.chats.find(chat => chat.title === "Imported Browser Backup");
  assert.ok(restoredImportedChat, "The imported conversation should survive reload");
  assert.equal(restoredImportedChat.id, importedChatState.id,
    "The imported conversation ID should remain stable after reload");
  assert.equal(restoredImportedChat.messages[0].attachments[0].name, "backup.txt",
    "The imported attachment metadata should survive reload");
  assert.ok(importedAfterReload.projects.some(project => project.name === "Imported Browser Project"),
    "The imported project should survive reload");
  assert.equal(mockedChatRequests.length, requestsBeforeImport,
    "Reloading imported backup data must not submit a chat request");
  assert.equal(mockedUnexpectedWorkerRequests, unexpectedRequestsBeforeImport,
    "Reloading imported guest data must not make an unexpected Worker request");
  assert.equal(await page.locator("#featureModal").isVisible(), false,
    "The data-controls modal should remain closed after a page reload");

  // Sweep real phone widths, including narrow devices and the wider modern phones.
  for (const width of [320, 360, 375, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    const layout = await page.evaluate(() => ({
      viewport: window.innerWidth,
      document: document.documentElement.scrollWidth,
      columns: getComputedStyle(document.getElementById("app")).gridTemplateColumns.trim().split(/\s+/).length,
      menuDisplay: getComputedStyle(document.getElementById("menuBtn")).display,
      sidebarPosition: getComputedStyle(document.querySelector(".sidebar")).position
    }));
    assert.ok(layout.document <= layout.viewport + 1, `Phone horizontal overflow at ${width}px: ${JSON.stringify(layout)}`);
    assert.equal(layout.columns, 1, `Phone app must use one column at ${width}px`);
    assert.notEqual(layout.menuDisplay, "none", `Phone menu must be visible at ${width}px`);
    assert.equal(layout.sidebarPosition, "fixed", `Phone navigation must use an off-canvas drawer at ${width}px`);
  }
  // Tablet widths get their own overflow check; their layout is intentionally distinct from phones.
  for (const width of [768, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    const dimensions = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, viewport: window.innerWidth }));
    assert.ok(dimensions.width <= dimensions.viewport + 1, `Horizontal overflow at ${width}px viewport: ${JSON.stringify(dimensions)}`);
  }
  await page.setViewportSize({ width: 390, height: 844 });

  await page.locator("#menuBtn").click();
  await page.locator("#app").evaluate(el => { if (!el.classList.contains("menu-open")) throw new Error("Mobile navigation did not open"); });
  await page.locator("#backdrop").click({ position: { x: 380, y: 420 }, force: true });
  await page.locator("#app").evaluate(el => { if (el.classList.contains("menu-open")) throw new Error("Mobile navigation did not close"); });

  const dimensions = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, viewport: window.innerWidth }));
  assert.ok(dimensions.width <= dimensions.viewport + 1, `Mobile horizontal overflow: ${JSON.stringify(dimensions)}`);

  for (const path of ["/status.html", "/support.html"]) {
    const result = await page.request.get(baseURL + path);
    assert.ok(result.ok(), `${path} returned HTTP ${result.status()}`);
    const body = await result.text();
    assert.ok(body.includes("<title>"), `${path} is missing a document title`);
    if (path === "/support.html") {
      assert.ok(body.includes("Optional support contributions are planned") && body.includes("payments are not available yet"), "Support page must distinguish planned contributions from unavailable checkout");
      assert.ok(body.includes("Report a bug or suggest an idea"), "Support page must direct testers to feedback");
      assert.equal(/id="supportForm"|id="customAmount"|data-amount=|Preview contribution/i.test(body), false, "Support page must not show nonfunctional payment controls");
    }
  }

  // Render the public beta support page at phone and desktop widths, not just fetch its HTML.
  const supportResponse = await page.goto(baseURL + "/support.html", {
    waitUntil: "domcontentloaded",
    timeout: 60000
  });
  assert.ok(supportResponse && supportResponse.ok(), `Support page returned HTTP ${supportResponse?.status()}`);
  const supportPhone = await page.evaluate(() => ({
    title: document.title,
    columns: getComputedStyle(document.querySelector(".grid")).gridTemplateColumns.trim().split(/\s+/).length,
    width: document.documentElement.scrollWidth,
    viewport: window.innerWidth,
    disclaimer: document.querySelector(".note")?.textContent || "",
    reportHref: document.querySelector('a[href*="github.com/aniable77/ai-squad/issues"]')?.getAttribute("href"),
    workspaceHref: document.querySelector('a[href="./index.html"]')?.getAttribute("href")
  }));
  assert.match(supportPhone.title, /Support Combinze/);
  assert.equal(supportPhone.columns, 1, "Support cards should stack on phone screens");
  assert.ok(supportPhone.width <= supportPhone.viewport + 1, `Support page has phone overflow: ${JSON.stringify(supportPhone)}`);
  assert.match(supportPhone.disclaimer, /Optional support contributions are planned/);
  assert.equal(supportPhone.reportHref, "https://github.com/aniable77/ai-squad/issues");
  assert.equal(supportPhone.workspaceHref, "./index.html");
  await page.setViewportSize({ width: 1440, height: 900 });
  const supportDesktopColumns = await page.locator(".grid").evaluate(el => getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length);
  assert.ok(supportDesktopColumns >= 2, "Support cards should use two columns on desktop");

  // Exercise the public status page using mocked health responses only.
  const statusPage = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const statusFailures = [];
  let failRouterHealth = false;
  statusPage.on("pageerror", error => statusFailures.push(error.message));
  const statusOrigin = new URL(baseURL).origin;
  const statusCors = {
    "access-control-allow-origin": statusOrigin,
    "access-control-allow-methods": "GET, HEAD, OPTIONS",
    "access-control-allow-headers": "apikey, authorization, x-client-info",
    "access-control-max-age": "86400",
    "content-type": "application/json",
    "vary": "Origin"
  };
  await statusPage.route("https://combinze-agent-router.reedyjhaddon.workers.dev/**", async route => {
    await route.fulfill({
      status: failRouterHealth ? 503 : 200,
      headers: statusCors,
      body: JSON.stringify({ ok: !failRouterHealth })
    });
  });
  await statusPage.route("https://xijmhboevhtjqlirdsoc.supabase.co/auth/v1/health**", async route => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: statusCors, body: "" });
      return;
    }
    await route.fulfill({ status: 200, headers: statusCors, body: JSON.stringify({ status: "ok" }) });
  });
  try {
    const statusResponse = await statusPage.goto(baseURL + "/status.html", {
      waitUntil: "domcontentloaded",
      timeout: 60000
    });
    assert.ok(statusResponse && statusResponse.ok(), `Status page returned HTTP ${statusResponse?.status()}`);
    await statusPage.locator("#headline").filter({ hasText: "All checked systems operational" }).waitFor({ timeout: 10000 });
    const statusPhone = await statusPage.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      viewport: window.innerWidth,
      router: document.querySelector("#router").className,
      auth: document.querySelector("#auth").className,
      lastChecked: document.querySelector("#updated").textContent,
      serviceLayout: getComputedStyle(document.querySelector("#router")).flexDirection
    }));
    assert.ok(statusPhone.width <= statusPhone.viewport + 1, `Status page has phone overflow: ${JSON.stringify(statusPhone)}`);
    assert.match(statusPhone.router, /ok/);
    assert.match(statusPhone.auth, /ok/);
    assert.match(statusPhone.lastChecked, /Last checked:/);
    assert.equal(statusPhone.serviceLayout, "column", "Phone status cards should stack their service state");

    failRouterHealth = true;
    await statusPage.locator("#refresh").click();
    await statusPage.locator("#headline").filter({ hasText: "A service needs attention" }).waitFor({ timeout: 10000 });
    assert.match(await statusPage.locator("#router").getAttribute("class"), /bad/);
    assert.match(await statusPage.locator("#auth").getAttribute("class"), /ok/);
    await statusPage.setViewportSize({ width: 1440, height: 900 });
    const statusDesktopLayout = await statusPage.locator("#router").evaluate(el => getComputedStyle(el).flexDirection);
    assert.equal(statusDesktopLayout, "row", "Desktop status cards should keep their horizontal service layout");
    assert.deepEqual(statusFailures, [], "Status page browser runtime errors were reported");
  } finally {
    await statusPage.close();
  }

  assert.deepEqual(failures, [], "Browser runtime errors were reported");

  // Confirm the desktop layout remains separate and is not forced into phone mode.
  const desktopPage = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const desktopFailures = [];
  desktopPage.on("pageerror", error => desktopFailures.push(error.message));
  try {
    const desktopResponse = await desktopPage.goto(baseURL + "/", { waitUntil: "domcontentloaded", timeout: 60000 });
    assert.ok(desktopResponse && desktopResponse.ok(), `Desktop workspace returned HTTP ${desktopResponse?.status()}`);
    await desktopPage.locator("#introGetStarted").waitFor({ state: "visible", timeout: 20000 });
    const desktopIntroColumns = await desktopPage.locator(".intro-hero").evaluate(el => getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length);
    assert.ok(desktopIntroColumns >= 2, "Desktop intro must retain its side-by-side composition");
    await desktopPage.locator("#introGetStarted").click();
    await desktopPage.locator("#guestMode").waitFor({ state: "visible", timeout: 10000 });
    await desktopPage.locator("#guestMode").click();
    await desktopPage.locator("#app").waitFor({ state: "visible", timeout: 15000 });
    const desktopLayout = await desktopPage.evaluate(() => ({
      columns: getComputedStyle(document.getElementById("app")).gridTemplateColumns.trim().split(/\s+/).length,
      menuDisplay: getComputedStyle(document.getElementById("menuBtn")).display,
      sidebarPosition: getComputedStyle(document.querySelector(".sidebar")).position
    }));
    assert.ok(desktopLayout.columns >= 2, "Desktop workspace must retain a sidebar column");
    assert.equal(desktopLayout.menuDisplay, "none", "Desktop must not show the phone menu button");
    assert.notEqual(desktopLayout.sidebarPosition, "fixed", "Desktop sidebar must remain in the workspace grid");
    assert.deepEqual(desktopFailures, [], "Desktop browser runtime errors were reported");
  } finally {
    await desktopPage.close();
  }

  // Verify an existing username/password account can still sign in. All Auth,
  // REST, and Worker traffic is intercepted; the synthetic credentials never
  // leave this browser test and no account is created.
  const loginPage = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const loginFailures = [];
  const passwordLoginRequests = [];
  const forbiddenSignupRequests = [];
  const unexpectedAuthRequests = [];
  const signedInProjectDeleteRequests = [];
  let failSignedInProjectDelete = false;
  const signedInConversationDeleteRequests = [];
  let signedInConversationSyncReads = 0;
  let signedInConversationUpserts = 0;
  const mockedCloudConversations = [];
  let failSignedInConversationDelete = false;
  let delaySignedInConversationDelete = false;
  const signedInMemoryDeleteRequests = [];
  const mockedCloudMemories = [];
  let signedInMemoryUpserts = 0;
  let signedInMemoryReads = 0;
  let failSignedInMemoryDelete = false;
  let delaySignedInMemoryDelete = false;
  const existingLoginEmail = "u-" + createHash("sha256").update("existingbetauser").digest("hex") + "@users.combinze.invalid";
  const mockLoginUser = {
    id: "11111111-1111-4111-8111-111111111111",
    aud: "authenticated",
    role: "authenticated",
    email: existingLoginEmail,
    email_confirmed_at: new Date().toISOString(),
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: { username: "existingbetauser", auth_method: "username" },
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };
  const secondLoginEmail = "u-" + createHash("sha256").update("secondbetauser").digest("hex") + "@users.combinze.invalid";
  const secondMockUser = {
    ...mockLoginUser,
    id: "22222222-2222-4222-8222-222222222222",
    email: secondLoginEmail,
    user_metadata: { username: "secondbetauser", auth_method: "username" }
  };
  let activeMockUser = mockLoginUser;
  loginPage.on("pageerror", error => loginFailures.push(error.message));
  await loginPage.route("https://xijmhboevhtjqlirdsoc.supabase.co/**", async route => {
    const request = route.request();
    const url = new URL(request.url());
    const corsHeaders = {
      "access-control-allow-origin": new URL(baseURL).origin,
      "access-control-allow-methods": "GET, POST, PATCH, DELETE, OPTIONS",
      "access-control-allow-headers": "apikey, authorization, content-type, x-client-info, prefer",
      "access-control-allow-credentials": "true",
      "content-type": "application/json",
      "vary": "Origin"
    };
    if (request.method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders, body: "" });
      return;
    }
    if (url.pathname === "/auth/v1/token" && url.searchParams.get("grant_type") === "password" && request.method() === "POST") {
      passwordLoginRequests.push(request.postDataJSON());
      const now = Math.floor(Date.now() / 1000);
      const base64url = value => Buffer.from(JSON.stringify(value)).toString("base64url");
      const accessToken = base64url({ alg: "HS256", typ: "JWT" }) + "." +
        base64url({ sub: activeMockUser.id, aud: "authenticated", role: "authenticated", exp: now + 3600, iat: now }) +
        ".mock-signature";
      await route.fulfill({
        status: 200,
        headers: corsHeaders,
        body: JSON.stringify({
          access_token: accessToken,
          token_type: "bearer",
          expires_in: 3600,
          expires_at: now + 3600,
          refresh_token: "mock-only-refresh-token",
          user: activeMockUser
        })
      });
      return;
    }
    if (url.pathname === "/auth/v1/signup" || url.pathname === "/functions/v1/username-signup") {
      forbiddenSignupRequests.push({ path: url.pathname, method: request.method() });
      await route.fulfill({ status: 403, headers: corsHeaders, body: JSON.stringify({ error: "New account creation is disabled in this smoke test." }) });
      return;
    }
    if (url.pathname === "/auth/v1/user") {
      await route.fulfill({ status: 200, headers: corsHeaders, body: JSON.stringify(activeMockUser) });
      return;
    }
    if (url.pathname === "/auth/v1/logout") {
      await route.fulfill({ status: 204, headers: corsHeaders, body: "" });
      return;
    }
    if (url.pathname === "/rest/v1/rpc/combinze_is_admin") {
      await route.fulfill({ status: 200, headers: corsHeaders, body: "false" });
      return;
    }
    if (url.pathname === "/rest/v1/conversations" && request.method() === "GET") {
      signedInConversationSyncReads++;
      await route.fulfill({
        status: 200,
        headers: corsHeaders,
        body: JSON.stringify(mockedCloudConversations.filter(row => row.user_id === activeMockUser.id))
      });
      return;
    }
    if (url.pathname === "/rest/v1/conversations" && request.method() === "POST") {
      signedInConversationUpserts++;
      const row = request.postDataJSON();
      const index = mockedCloudConversations.findIndex(existing => existing.id === row.id && existing.user_id === row.user_id);
      if (index >= 0) mockedCloudConversations[index] = row;
      else mockedCloudConversations.push(row);
      await route.fulfill({ status: 204, headers: corsHeaders, body: "" });
      return;
    }
    if (url.pathname === "/rest/v1/conversations" && request.method() === "DELETE") {
      const chatId = url.searchParams.get("id")?.replace(/^eq\./, "") || "";
      signedInConversationDeleteRequests.push({
        chatId,
        authorization: request.headers()["authorization"] || ""
      });
      if (delaySignedInConversationDelete) await new Promise(resolve => setTimeout(resolve, 500));
      if (failSignedInConversationDelete) {
        await route.fulfill({ status: 503, headers: corsHeaders, body: JSON.stringify({ message: "Synthetic conversation delete failure." }) });
      } else {
        for (let i = mockedCloudConversations.length - 1; i >= 0; i--) {
          if (mockedCloudConversations[i].id === chatId && mockedCloudConversations[i].user_id === activeMockUser.id) {
            mockedCloudConversations.splice(i, 1);
          }
        }
        await route.fulfill({ status: 204, headers: corsHeaders, body: "" });
      }
      return;
    }
    const normalizedPath = url.pathname.replace(/\/+$/, "");
    if (normalizedPath === "/rest/v1/squad_memories" && request.method() === "GET") {
      signedInMemoryReads++;
      await route.fulfill({
        status: 200,
        headers: corsHeaders,
        body: JSON.stringify(mockedCloudMemories.filter(row => row.user_id === activeMockUser.id))
      });
      return;
    }
    if (normalizedPath === "/rest/v1/squad_memories" && request.method() === "POST") {
      signedInMemoryUpserts++;
      const row = request.postDataJSON();
      const index = mockedCloudMemories.findIndex(existing => existing.id === row.id && existing.user_id === row.user_id);
      if (index >= 0) mockedCloudMemories[index] = row;
      else mockedCloudMemories.push(row);
      await route.fulfill({ status: 204, headers: corsHeaders, body: "" });
      return;
    }
    if (normalizedPath === "/rest/v1/squad_memories" && request.method() === "PATCH") {
      const idValue = url.searchParams.get("id") || "";
      const userIdValue = url.searchParams.get("user_id") || "";
      const id = idValue.startsWith("eq.") ? idValue.slice(3) : idValue;
      const userId = userIdValue.startsWith("eq.") ? userIdValue.slice(3) : userIdValue;
      const patch = request.postDataJSON();
      const row = mockedCloudMemories.find(existing => existing.id === id && existing.user_id === userId);
      if (row) Object.assign(row, patch);
      await route.fulfill({ status: 204, headers: corsHeaders, body: "" });
      return;
    }
    if (normalizedPath === "/rest/v1/squad_memories" && request.method() === "DELETE") {
      const idValue = url.searchParams.get("id") || "";
      const userIdValue = url.searchParams.get("user_id") || "";
      const id = idValue.startsWith("eq.") ? idValue.slice(3) : idValue;
      const userId = userIdValue.startsWith("eq.") ? userIdValue.slice(3) : userIdValue;
      signedInMemoryDeleteRequests.push({ id, userId, authorization: request.headers()["authorization"] || "" });
      if (delaySignedInMemoryDelete) await new Promise(resolve => setTimeout(resolve, 500));
      if (failSignedInMemoryDelete) {
        await route.fulfill({ status: 503, headers: corsHeaders, body: JSON.stringify({ message: "Synthetic memory delete failure." }) });
      } else {
        for (let i = mockedCloudMemories.length - 1; i >= 0; i--) {
          if (mockedCloudMemories[i].id === id && mockedCloudMemories[i].user_id === userId) mockedCloudMemories.splice(i, 1);
        }
        await route.fulfill({ status: 204, headers: corsHeaders, body: "" });
      }
      return;
    }
    if (url.pathname === "/rest/v1/projects" && request.method() === "DELETE") {
      signedInProjectDeleteRequests.push({
        projectId: url.searchParams.get("id")?.replace(/^eq\./, "") || "",
        authorization: request.headers()["authorization"] || ""
      });
      if (failSignedInProjectDelete) {
        await route.fulfill({ status: 503, headers: corsHeaders, body: JSON.stringify({ message: "Synthetic project delete failure." }) });
      } else {
        await route.fulfill({ status: 204, headers: corsHeaders, body: "" });
      }
      return;
    }
    if (url.pathname.startsWith("/rest/v1/")) {
      await route.fulfill({ status: 200, headers: corsHeaders, body: "[]" });
      return;
    }
    if (url.pathname.startsWith("/auth/v1/")) {
      await route.fulfill({ status: 200, headers: corsHeaders, body: "{}" });
      return;
    }
    unexpectedAuthRequests.push({ path: url.pathname, method: request.method() });
    await route.fulfill({ status: 404, headers: corsHeaders, body: JSON.stringify({ error: "Unexpected Supabase request in mocked login test." }) });
  });
  await loginPage.route("https://combinze-agent-router.reedyjhaddon.workers.dev/**", async route => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = {
      "access-control-allow-origin": new URL(baseURL).origin,
      "access-control-allow-methods": "GET, POST, OPTIONS",
      "access-control-allow-headers": "Content-Type, Authorization",
      "content-type": "application/json",
      "vary": "Origin"
    };
    if (request.method() === "OPTIONS") {
      await route.fulfill({ status: 200, headers, body: "" });
      return;
    }
    if (url.pathname === "/usage" && request.method() === "GET") {
      await route.fulfill({ status: 200, headers, body: JSON.stringify({ used: 0, limit: 20, resetAt: new Date(Date.now() + 3600000).toISOString() }) });
      return;
    }
    await route.fulfill({ status: 404, headers, body: JSON.stringify({ error: "Unexpected Worker request in mocked login test." }) });
  });
  try {
    const loginResponse = await loginPage.goto(baseURL + "/", { waitUntil: "domcontentloaded", timeout: 60000 });
    assert.ok(loginResponse && loginResponse.ok(), `Mocked-login workspace returned HTTP ${loginResponse?.status()}`);
    await loginPage.locator("#introGetStarted").click();
    await loginPage.locator("#authForm").waitFor({ state: "visible" });
    await loginPage.locator("#authEmail").fill("existingbetauser");
    await loginPage.locator("#authPassword").fill("mock-only-password");
    await loginPage.locator("#authSubmit").click();
    await loginPage.locator("#app").waitFor({ state: "visible", timeout: 15000 });
    await loginPage.evaluate(() => document.getElementById("onboardingSkip")?.click());
    await loginPage.locator("#onboardingOverlay").waitFor({ state: "hidden" });
    assert.equal(passwordLoginRequests.length, 1, "An existing username/password login should call the password-login endpoint once");
    assert.equal(passwordLoginRequests[0].email, existingLoginEmail,
      "Existing usernames should still map to their established internal login address");
    assert.equal(passwordLoginRequests[0].password, "mock-only-password", "The mocked existing-account password should be submitted only to the intercepted endpoint");
    assert.equal(forbiddenSignupRequests.length, 0, "An existing-account login must not call either signup endpoint");
    assert.deepEqual(unexpectedAuthRequests, [], "The mocked login test made an unexpected Supabase request");
    assert.deepEqual(loginFailures, [], "The mocked existing-account login reported a browser runtime error");

    // Simulate two existing accounts in the same browser and prove that their
    // local caches remain partitioned when the user switches accounts.
    const accountAChat = {
      id: "account-a-private-chat",
      title: "Account A private chat",
      agent: "thinker",
      agents: ["thinker"],
      makerMode: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: []
    };
    const accountAProject = {
      id: "account-a-private-project",
      name: "Account A private project",
      description: "",
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    // Wait for both initial cloud reads to finish before seeding the fixture;
    // otherwise a successful empty response could overwrite this local cache.
    await loginPage.waitForFunction(
      () => document.getElementById("cloudSyncStatus")?.textContent?.startsWith("Cloud synced"),
      null,
      { timeout: 15000 }
    );
    await loginPage.locator("#menuBtn").click();
    await loginPage.locator('[data-view="projects"]').click();
    await loginPage.locator("#featureContent .feature-note")
      .filter({ hasText: "Cloud synced" })
      .waitFor({ state: "visible", timeout: 15000 });
    await loginPage.locator("#featureClose").click();
    await loginPage.evaluate(({ userId, chat, project }) => {
      localStorage.setItem("combinze_ai_squad_chats_v2_" + userId, JSON.stringify([chat]));
      localStorage.setItem("combinze_projects_" + userId, JSON.stringify([project]));
      localStorage.setItem("combinze_squad_memory_" + userId, JSON.stringify([
        { id: "33333333-3333-4333-8333-333333333333", text: "Private note for account A", source: "user-approved" }
      ]));
    }, { userId: mockLoginUser.id, chat: accountAChat, project: accountAProject });

    await loginPage.locator("#menuBtn").click();
    await loginPage.locator('[data-view="settings"]').click();
    await loginPage.locator("#featureModal").waitFor({ state: "visible" });
    const switchRow = loginPage.locator("#featureContent .feature-row").filter({ hasText: "Switch account" });
    await switchRow.getByRole("button", { name: "Switch" }).click();
    await loginPage.locator("#authForm").waitFor({ state: "visible", timeout: 10000 });

    activeMockUser = secondMockUser;
    await loginPage.locator("#authEmail").fill("secondbetauser");
    await loginPage.locator("#authPassword").fill("mock-only-password");
    await loginPage.locator("#authSubmit").click();
    await loginPage.locator("#app").waitFor({ state: "visible", timeout: 15000 });
    await loginPage.evaluate(() => document.getElementById("onboardingSkip")?.click());
    await loginPage.locator("#onboardingOverlay").waitFor({ state: "hidden" });

    const accountBState = await loginPage.evaluate(({ userA, userB }) => ({
      activeTitle: document.getElementById("currentTitle")?.textContent?.trim() || "",
      accountAChats: JSON.parse(localStorage.getItem("combinze_ai_squad_chats_v2_" + userA) || "[]"),
      accountBChats: JSON.parse(localStorage.getItem("combinze_ai_squad_chats_v2_" + userB) || "[]"),
      accountAProjects: JSON.parse(localStorage.getItem("combinze_projects_" + userA) || "[]"),
      accountBProjects: JSON.parse(localStorage.getItem("combinze_projects_" + userB) || "[]"),
      accountAMemory: JSON.parse(localStorage.getItem("combinze_squad_memory_" + userA) || "[]"),
      accountBMemory: JSON.parse(localStorage.getItem("combinze_squad_memory_" + userB) || "[]")
    }), { userA: mockLoginUser.id, userB: secondMockUser.id });
    assert.equal(accountBState.activeTitle, "New chat",
      "A newly signed-in account must not display the previous account's active chat");
    assert.equal(accountBState.accountAChats[0]?.id, accountAChat.id,
      "Switching accounts must preserve account A's local conversation cache");
    assert.equal(accountBState.accountBChats.some(chat => chat.id === accountAChat.id), false,
      "Account B must never load account A's local conversations");
    assert.equal(accountBState.accountAProjects[0]?.id, accountAProject.id,
      "Switching accounts must preserve account A's local project cache");
    assert.equal(accountBState.accountBProjects.some(project => project.id === accountAProject.id), false,
      "Account B must never load account A's local projects");
    assert.equal(accountBState.accountAMemory[0]?.text, "Private note for account A",
      "Switching accounts must preserve account A's local memory content");
    assert.match(accountBState.accountAMemory[0]?.id || "", /^[0-9a-f-]{36}$/i,
      "Legacy memory IDs should be normalized to UUIDs before cloud sync");
    assert.equal(accountBState.accountBMemory.some(memory => memory.text === "Private note for account A"), false,
      "Account B must never load account A's saved memory content");
    assert.equal(passwordLoginRequests.length, 2,
      "The browser should complete both isolated synthetic existing-account logins");
    assert.equal(passwordLoginRequests[1].email, secondLoginEmail,
      "The second account should use its own established username alias");

    // Signed-in project deletes must be server-confirmed before the local cache is removed.
    await loginPage.waitForFunction(
      () => document.getElementById("cloudSyncStatus")?.textContent?.startsWith("Cloud synced"),
      null,
      { timeout: 15000 }
    );
    await loginPage.locator("#menuBtn").click();
    await loginPage.locator('[data-view="projects"]').click();
    await loginPage.locator("#featureContent .feature-note").filter({ hasText: "Cloud synced" })
      .waitFor({ state: "visible", timeout: 15000 });
    const deleteProjectName = "Account B Delete Test Project";
    await loginPage.locator("#projectNameInput").fill(deleteProjectName);
    await loginPage.locator("#featureContent button").filter({ hasText: "Create project" }).click();
    await loginPage.locator("#featureContent .feature-row").filter({ hasText: deleteProjectName })
      .waitFor({ state: "visible", timeout: 15000 });
    const deleteProjectState = await loginPage.evaluate(userId =>
      JSON.parse(localStorage.getItem("combinze_projects_" + userId) || "[]")
        .find(project => project.name === "Account B Delete Test Project"),
      secondMockUser.id
    );
    assert.ok(deleteProjectState?.id, "The signed-in delete fixture should have a local project ID");

    failSignedInProjectDelete = true;
    const failedProjectDeleteDialog = loginPage.waitForEvent("dialog").then(async dialog => {
      assert.equal(dialog.type(), "confirm", "Deleting a signed-in project should require confirmation");
      await dialog.accept();
    });
    await loginPage.locator("#featureContent .feature-row").filter({ hasText: deleteProjectName })
      .getByRole("button", { name: "Delete" }).click();
    await failedProjectDeleteDialog;
    await loginPage.locator("#featureContent .feature-note")
      .filter({ hasText: "Delete failed" }).waitFor({ state: "visible", timeout: 10000 });
    const afterFailedDelete = await loginPage.evaluate(userId => ({
      projects: JSON.parse(localStorage.getItem("combinze_projects_" + userId) || "[]"),
      rowCount: [...document.querySelectorAll("#featureContent .feature-row")]
        .filter(row => row.textContent.includes("Account B Delete Test Project")).length
    }), secondMockUser.id);
    assert.ok(afterFailedDelete.projects.some(project => project.id === deleteProjectState.id),
      "A failed cloud delete must keep the signed-in project in local storage");
    assert.equal(afterFailedDelete.rowCount, 1,
      "A failed cloud delete must keep the project visible for retry");
    assert.equal(signedInProjectDeleteRequests.length, 1,
      "The failed project delete should issue one cloud DELETE");
    assert.equal(signedInProjectDeleteRequests[0].projectId, deleteProjectState.id,
      "The failed delete should target only the selected project");
    assert.match(signedInProjectDeleteRequests[0].authorization, /^Bearer /,
      "The cloud delete must use the signed-in account session");

    failSignedInProjectDelete = false;
    const successfulProjectDeleteDialog = loginPage.waitForEvent("dialog").then(async dialog => {
      assert.equal(dialog.type(), "confirm", "Retrying a signed-in project delete should require confirmation");
      await dialog.accept();
    });
    await loginPage.locator("#featureContent .feature-row").filter({ hasText: deleteProjectName })
      .getByRole("button", { name: "Delete" }).click();
    await successfulProjectDeleteDialog;
    await loginPage.waitForFunction(({ userId, id }) =>
      !JSON.parse(localStorage.getItem("combinze_projects_" + userId) || "[]")
        .some(project => project.id === id),
      { userId: secondMockUser.id, id: deleteProjectState.id },
      { timeout: 10000 }
    );
    assert.equal(signedInProjectDeleteRequests.length, 2,
      "A successful retry should issue exactly one additional cloud DELETE");
    assert.equal(signedInProjectDeleteRequests[1].projectId, deleteProjectState.id,
      "The successful retry should target the same selected project");

    // Signed-in chat deletes must serialize with the background Library sync.
    await loginPage.locator("#featureClose").click();
    await loginPage.locator("#menuBtn").click();
    await loginPage.locator("#newChat").click();
    await loginPage.waitForFunction(userId => {
      const chats = JSON.parse(localStorage.getItem("combinze_ai_squad_chats_v2_" + userId) || "[]");
      return chats.length === 1;
    }, secondMockUser.id, { timeout: 10000 });
    const deleteChatState = await loginPage.evaluate(userId =>
      JSON.parse(localStorage.getItem("combinze_ai_squad_chats_v2_" + userId) || "[]")[0],
      secondMockUser.id
    );
    assert.ok(deleteChatState?.id, "The signed-in chat delete fixture should have a local ID");
    await loginPage.locator("#menuBtn").click();
    await loginPage.locator('[data-view="library"]').click();
    await loginPage.locator("#featureContent .library-chat-row").filter({ hasText: "New chat" })
      .waitFor({ state: "visible", timeout: 10000 });
    await loginPage.locator("#featureContent").getByRole("button", { name: "Sync now" }).click();
    await loginPage.waitForFunction(
      () => document.getElementById("libraryCloudSyncStatus")?.textContent?.startsWith("Cloud synced"),
      null,
      { timeout: 15000 }
    );
    assert.ok(mockedCloudConversations.some(row => row.id === deleteChatState.id),
      "A signed-in conversation should be present in the mocked cloud before deletion");

    failSignedInConversationDelete = true;
    delaySignedInConversationDelete = true;
    const failedConversationDeleteAlert = loginPage.waitForEvent("dialog", { predicate: dialog => dialog.type() === "alert" });
    const failedConversationDeleteConfirm = loginPage.waitForEvent("dialog", { predicate: dialog => dialog.type() === "confirm" }).then(async dialog => {
      assert.equal(dialog.type(), "confirm", "Deleting a signed-in conversation should require confirmation");
      await dialog.accept();
    });
    await loginPage.locator("#featureContent .library-chat-row").filter({ hasText: "New chat" })
      .getByRole("button", { name: "Delete" }).click();
    await failedConversationDeleteConfirm;
    const syncReadsBeforeDeleteLock = signedInConversationSyncReads;
    const syncWritesBeforeDeleteLock = signedInConversationUpserts;
    await loginPage.locator("#featureContent").getByRole("button", { name: "Sync now" }).click();
    await loginPage.waitForTimeout(120);
    assert.equal(signedInConversationSyncReads, syncReadsBeforeDeleteLock,
      "A Cloud Library sync requested during deletion must wait rather than reading the record mid-delete");
    assert.equal(signedInConversationUpserts, syncWritesBeforeDeleteLock,
      "A Cloud Library sync requested during deletion must not upsert the record until deletion finishes");
    const failedConversationAlert = await failedConversationDeleteAlert;
    assert.equal(failedConversationAlert.type(), "alert",
      "A failed signed-in conversation delete should be announced");
    await failedConversationAlert.accept();
    delaySignedInConversationDelete = false;
    assert.ok(signedInConversationDeleteRequests.length === 1,
      "The failed conversation delete should issue one cloud DELETE");
    assert.equal(signedInConversationDeleteRequests[0].chatId, deleteChatState.id,
      "The failed delete should target only the selected conversation");
    assert.match(signedInConversationDeleteRequests[0].authorization, /^Bearer /,
      "The conversation delete must use the signed-in account session");
    assert.ok(mockedCloudConversations.some(row => row.id === deleteChatState.id),
      "A failed cloud delete must leave the server-side conversation present");
    const localChatAfterFailure = await loginPage.evaluate(({ userId, id }) =>
      JSON.parse(localStorage.getItem("combinze_ai_squad_chats_v2_" + userId) || "[]")
        .some(chat => chat.id === id),
      { userId: secondMockUser.id, id: deleteChatState.id }
    );
    assert.equal(localChatAfterFailure, true,
      "A failed cloud delete must keep the signed-in conversation in local storage");

    await loginPage.waitForFunction(
      () => document.getElementById("cloudSyncStatus")?.textContent?.startsWith("Cloud synced"),
      null,
      { timeout: 15000 }
    );
    failSignedInConversationDelete = false;
    const successfulConversationDeleteConfirm = loginPage.waitForEvent("dialog").then(async dialog => {
      assert.equal(dialog.type(), "confirm", "Retrying a signed-in conversation delete should require confirmation");
      await dialog.accept();
    });
    await loginPage.locator("#featureContent .library-chat-row").filter({ hasText: "New chat" })
      .getByRole("button", { name: "Delete" }).click();
    await successfulConversationDeleteConfirm;
    await loginPage.waitForFunction(({ userId, id }) =>
      !JSON.parse(localStorage.getItem("combinze_ai_squad_chats_v2_" + userId) || "[]")
        .some(chat => chat.id === id),
      { userId: secondMockUser.id, id: deleteChatState.id },
      { timeout: 10000 }
    );
    assert.equal(signedInConversationDeleteRequests.length, 2,
      "A successful conversation retry should issue exactly one additional cloud DELETE");
    assert.equal(signedInConversationDeleteRequests[1].chatId, deleteChatState.id,
      "The successful retry should target the same selected conversation");
    assert.equal(mockedCloudConversations.some(row => row.id === deleteChatState.id), false,
      "A successful cloud delete must remove the mocked server-side conversation");

    // Signed-in single-memory deletion must serialize with background memory uploads.
    await loginPage.locator("#featureClose").click();
    await loginPage.locator("#menuBtn").click();
    await loginPage.locator('[data-view="settings"]').click();
    await loginPage.locator("#featureContent .feature-row").filter({ hasText: "Squad memory" })
      .getByRole("button", { name: "Manage" }).click();
    await loginPage.locator("#featureContent [role='status']").filter({ hasText: "Private memories synced." })
      .waitFor({ state: "visible", timeout: 15000 });
    const signedInMemoryText = "Account B approved preference for concise coding answers.";
    await loginPage.locator('#featureContent textarea[placeholder="Add a preference for the Squad to remember…"]').fill(signedInMemoryText);
    const firstMemoryUpsert = loginPage.waitForResponse(response =>
      response.url().includes("/rest/v1/squad_memories") && response.request().method() === "POST" && response.status() === 204
    ).catch(() => null);
    await loginPage.locator("#featureContent button").filter({ hasText: "Add memory" }).click();
    const firstMemoryResponse = await firstMemoryUpsert;
    assert.ok(firstMemoryResponse, "The signed-in memory should upload to the mocked cloud");
    const signedInMemoryId = await loginPage.evaluate(({ userId, text }) => {
      const items = JSON.parse(localStorage.getItem("combinze_squad_memory_" + userId) || "[]");
      return items.find(item => item.text === text)?.id || "";
    }, { userId: secondMockUser.id, text: signedInMemoryText });
    assert.match(signedInMemoryId, /^[0-9a-f-]{36}$/i, "The signed-in memory fixture should have a UUID");
    assert.ok(mockedCloudMemories.some(row => row.id === signedInMemoryId && row.user_id === secondMockUser.id),
      "A signed-in memory should be present in the mocked cloud before deletion");
    const memoryDeleteButton = loginPage.locator(`#featureContent .feature-row[data-memory-id="${signedInMemoryId}"] .squad-memory-delete`);
    assert.equal(await memoryDeleteButton.count(), 1,
      "The newly added signed-in memory should have one stable Delete control");

    failSignedInMemoryDelete = true;
    delaySignedInMemoryDelete = true;
    const memoryDeleteConfirm = loginPage.waitForEvent("dialog", { predicate: dialog => dialog.type() === "confirm" })
      .then(dialog => dialog.accept());
    const memoryDeleteRequest = loginPage.waitForRequest(request =>
      request.url().includes("/rest/v1/squad_memories") && request.method() === "DELETE"
    ).catch(() => null);
    const memoryDeleteResponse = loginPage.waitForResponse(response =>
      response.url().includes("/rest/v1/squad_memories") && response.request().method() === "DELETE"
    ).catch(() => null);
    const queuedMemorySyncStatuses = [];
    let resolveQueuedMemorySyncs;
    const queuedMemorySyncsDone = new Promise(resolve => { resolveQueuedMemorySyncs = resolve; });
    const queuedMemorySyncListener = response => {
      if (response.url().includes("/rest/v1/squad_memories") &&
          response.request().method() === "POST" &&
          queuedMemorySyncStatuses.length < 2) {
        queuedMemorySyncStatuses.push(response.status());
        if (queuedMemorySyncStatuses.length === 2) {
          loginPage.off("response", queuedMemorySyncListener);
          resolveQueuedMemorySyncs();
        }
      }
    };
    loginPage.on("response", queuedMemorySyncListener);
    await memoryDeleteButton.click();
    await memoryDeleteConfirm;
    const deleteRequest = await memoryDeleteRequest;
    assert.ok(deleteRequest, "The signed-in memory DELETE request should reach the mocked cloud");
    assert.ok(signedInMemoryDeleteRequests.length > 0,
      "The memory DELETE should reach the expected mocked Supabase project; received request URL: " + deleteRequest.url());
    assert.equal(signedInMemoryDeleteRequests.at(-1).id, signedInMemoryId,
      "The memory delete should target only the selected note");
    assert.equal(signedInMemoryDeleteRequests.at(-1).userId, secondMockUser.id,
      "The memory delete must be scoped to the signed-in account");
    assert.match(signedInMemoryDeleteRequests.at(-1).authorization, /^Bearer /,
      "The memory delete must use the verified account session");

    const memoryUpsertsBeforeQueuedSync = signedInMemoryUpserts;
    const secondMemoryText = "A second preference saved while the first note is being deleted.";
    await loginPage.locator('#featureContent textarea[placeholder="Add a preference for the Squad to remember…"]').fill(secondMemoryText);
    await loginPage.locator("#featureContent button").filter({ hasText: "Add memory" }).click();
    await loginPage.waitForTimeout(120);
    assert.equal(signedInMemoryUpserts, memoryUpsertsBeforeQueuedSync,
      "Adding a second memory must queue its cloud upload while the first deletion is in flight");

    const failedMemoryDeleteResponse = await memoryDeleteResponse;
    assert.ok(failedMemoryDeleteResponse, "The failed memory DELETE should return a response");
    assert.equal(failedMemoryDeleteResponse.status(), 503,
      "A failed single-memory delete should receive the mocked 503 response");
    await loginPage.locator("#featureContent [role='status']").filter({ hasText: "Memory delete failed (503)" })
      .waitFor({ state: "visible", timeout: 10000 });
    const memoryAfterFailure = await loginPage.evaluate(({ userId, id, secondText }) => {
      const items = JSON.parse(localStorage.getItem("combinze_squad_memory_" + userId) || "[]");
      return { first: items.some(item => item.id === id), second: items.some(item => item.text === secondText) };
    }, { userId: secondMockUser.id, id: signedInMemoryId, secondText: secondMemoryText });
    assert.equal(memoryAfterFailure.first, true,
      "A failed cloud memory delete must keep the local memory");
    assert.equal(memoryAfterFailure.second, true,
      "The second memory added during the delete must remain locally saved");
    assert.ok(mockedCloudMemories.some(row => row.id === signedInMemoryId && row.user_id === secondMockUser.id),
      "A failed cloud memory delete must keep the mocked server-side memory");

    await queuedMemorySyncsDone;
    assert.deepEqual(queuedMemorySyncStatuses, [204, 204],
      "The deferred memory sync should upload both retained memories after the failed delete unlocks");
    assert.equal(signedInMemoryUpserts, memoryUpsertsBeforeQueuedSync + 2,
      "The deferred memory sync should upload the two retained notes after deletion settles");
    assert.ok(mockedCloudMemories.some(row => row.id === signedInMemoryId && row.user_id === secondMockUser.id),
      "The queued sync after a failed delete must preserve the still-saved memory");
    const secondMemoryId = await loginPage.evaluate(({ userId, text }) => {
      const items = JSON.parse(localStorage.getItem("combinze_squad_memory_" + userId) || "[]");
      return items.find(item => item.text === text)?.id || "";
    }, { userId: secondMockUser.id, text: secondMemoryText });
    assert.ok(mockedCloudMemories.some(row => row.id === secondMemoryId && row.user_id === secondMockUser.id),
      "The queued sync must upload the second memory that was added during deletion");

    failSignedInMemoryDelete = false;
    delaySignedInMemoryDelete = false;
    const successfulMemoryDeleteConfirm = loginPage.waitForEvent("dialog", { predicate: dialog => dialog.type() === "confirm" })
      .then(dialog => dialog.accept());
    const successfulMemoryDeleteResponse = loginPage.waitForResponse(response =>
      response.url().includes("/rest/v1/squad_memories") && response.request().method() === "DELETE" && response.status() === 204
    ).catch(() => null);
    await memoryDeleteButton.click();
    await successfulMemoryDeleteConfirm;
    const successResponse = await successfulMemoryDeleteResponse;
    assert.ok(successResponse, "The successful memory DELETE should return a response");
    assert.equal(successResponse.status(), 204);
    await loginPage.waitForFunction(({ userId, id }) =>
      !JSON.parse(localStorage.getItem("combinze_squad_memory_" + userId) || "[]").some(item => item.id === id),
      { userId: secondMockUser.id, id: signedInMemoryId },
      { timeout: 10000 }
    );
    assert.equal(mockedCloudMemories.some(row => row.id === signedInMemoryId && row.user_id === secondMockUser.id), false,
      "A successful cloud memory delete must remove the server-side memory");
    assert.ok(mockedCloudMemories.some(row => row.id === secondMemoryId && row.user_id === secondMockUser.id),
      "Deleting one memory must retain the other account-owned memory");
    await loginPage.waitForTimeout(150);
    assert.equal(mockedCloudMemories.some(row => row.id === signedInMemoryId && row.user_id === secondMockUser.id), false,
      "Queued memory sync must not recreate a successfully deleted memory");



  } finally {
    await loginPage.close();
  }

  // Exercise the signed-in account-deletion UI with a synthetic Supabase user.
    // Every Supabase and Worker request is intercepted; this test never uses a real account.
    const deletionPage = await browser.newPage({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true
    });
    const deletionPageErrors = [];
    const syntheticUserId = "550e8400-e29b-41d4-a716-446655440000";
    const syntheticUser = {
      id: syntheticUserId,
      aud: "authenticated",
      role: "authenticated",
      email: "smoke-delete@example.invalid",
      email_confirmed_at: new Date().toISOString(),
      app_metadata: { provider: "email", providers: ["email"] },
      user_metadata: { username: "smoke-delete-user" },
      identities: [],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      is_anonymous: false
    };
    const tokenPayload = Buffer.from(JSON.stringify({
      sub: syntheticUserId,
      role: "authenticated",
      aud: "authenticated",
      exp: Math.floor(Date.now() / 1000) + 3600,
      iat: Math.floor(Date.now() / 1000)
    })).toString("base64url");
    const syntheticAccessToken = "eyJhbGciOiJub25lIn0." + tokenPayload + ".synthetic-signature";
    const deletionOrigin = new URL(baseURL).origin;
    const supabaseMockHeaders = {
      "access-control-allow-origin": deletionOrigin,
      "access-control-allow-credentials": "true",
      "access-control-allow-methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
      "access-control-allow-headers": "apikey, authorization, content-type, x-client-info, x-supabase-api-version, prefer",
      "access-control-max-age": "86400",
      "content-type": "application/json",
      "vary": "Origin"
    };
    const mockedDeletionCalls = [];
    const unexpectedDeletionSupabaseRequests = [];
    let unexpectedDeletionWorkerRequests = 0;
  
    deletionPage.on("pageerror", error => deletionPageErrors.push(error.message));
    deletionPage.on("dialog", async dialog => {
      if (dialog.type() === "prompt") await dialog.accept("DELETE MY ACCOUNT");
      else await dialog.accept();
    });
  
    await deletionPage.addInitScript(({ userId }) => {
      localStorage.setItem("combinze_ai_squad_chats_v2_" + userId, "[]");
      localStorage.setItem("combinze_projects_" + userId, "[]");
      localStorage.setItem("combinze_squad_memory_" + userId, "synthetic-memory");
      localStorage.setItem("combinze_squad_memory_enabled_" + userId, "true");
      localStorage.setItem("combinze_squad_memory_migrated_" + userId, "1");
      localStorage.setItem("combinze_saved_prompts_" + userId, "[]");
      localStorage.setItem("combinze_recent_accounts_v2", JSON.stringify([
        "smoke-delete-user",
        "smoke-delete@example.invalid",
        "other_user"
      ]));
      localStorage.removeItem("combinze_guest_mode");
      localStorage.setItem("sb-xijmhboevhtjqlirdsoc-auth-token", JSON.stringify({
        access_token: "eyJhbGciOiJub25lIn0." + btoa(JSON.stringify({
          sub: userId, role: "authenticated", aud: "authenticated",
          exp: Math.floor(Date.now() / 1000) + 3600,
          iat: Math.floor(Date.now() / 1000)
        })).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_") + ".synthetic-signature",
        token_type: "bearer",
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        refresh_token: "synthetic-refresh-token",
        user: {
          id: userId, aud: "authenticated", role: "authenticated",
          email: "smoke-delete@example.invalid",
          email_confirmed_at: new Date().toISOString(),
          app_metadata: { provider: "email", providers: ["email"] },
          user_metadata: { username: "smoke-delete-user" },
          identities: [], created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(), is_anonymous: false
        }
      }));
    }, { userId: syntheticUserId });
  
    await deletionPage.route("https://xijmhboevhtjqlirdsoc.supabase.co/**", async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (request.method() === "OPTIONS") {
        await route.fulfill({ status: 204, headers: supabaseMockHeaders, body: "" });
        return;
      }
      if (url.pathname === "/auth/v1/token" && request.method() === "POST") {
        await route.fulfill({
          status: 200,
          headers: supabaseMockHeaders,
          body: JSON.stringify({
            access_token: syntheticAccessToken,
            token_type: "bearer",
            expires_in: 3600,
            expires_at: Math.floor(Date.now() / 1000) + 3600,
            refresh_token: "synthetic-refresh-token",
            user: syntheticUser
          })
        });
        return;
      }
      if (url.pathname === "/auth/v1/user" && request.method() === "GET") {
        await route.fulfill({ status: 200, headers: supabaseMockHeaders, body: JSON.stringify(syntheticUser) });
        return;
      }
      if (url.pathname === "/auth/v1/logout" && request.method() === "POST") {
        await route.fulfill({ status: 204, headers: supabaseMockHeaders, body: "" });
        return;
      }
      if (url.pathname === "/rest/v1/rpc/combinze_is_admin" && request.method() === "POST") {
        await route.fulfill({ status: 200, headers: supabaseMockHeaders, body: "false" });
        return;
      }
      if (["/rest/v1/conversations", "/rest/v1/projects", "/rest/v1/squad_memories", "/rest/v1/admin_members"].includes(url.pathname)) {
        await route.fulfill({ status: 200, headers: supabaseMockHeaders, body: "[]" });
        return;
      }
      unexpectedDeletionSupabaseRequests.push(request.method() + " " + url.pathname);
      await route.fulfill({
        status: 503,
        headers: supabaseMockHeaders,
        body: JSON.stringify({ error: "Unexpected Supabase request blocked by signed-in deletion smoke test." })
      });
    });
  
    await deletionPage.route("https://combinze-agent-router.reedyjhaddon.workers.dev/**", async route => {
      const request = route.request();
      const url = new URL(request.url());
      const workerCors = {
        "access-control-allow-origin": deletionOrigin,
        "access-control-allow-methods": "GET, POST, OPTIONS",
        "access-control-allow-headers": "Content-Type, Authorization",
        "access-control-max-age": "86400",
        "content-type": "application/json",
        "vary": "Origin"
      };
      if (request.method() === "OPTIONS") {
        await route.fulfill({ status: 204, headers: workerCors, body: "" });
        return;
      }
      if (url.pathname === "/usage" && request.method() === "GET") {
        await route.fulfill({
          status: 200,
          headers: workerCors,
          body: JSON.stringify({ used: 0, limit: 20, resetAt: new Date(Date.now() + 3600000).toISOString() })
        });
        return;
      }
      if (url.pathname === "/account/delete" && request.method() === "POST") {
        mockedDeletionCalls.push({
          authorization: request.headers().authorization || "",
          payload: request.postDataJSON()
        });
        await route.fulfill({
          status: 200,
          headers: workerCors,
          body: JSON.stringify({
            success: true,
            deleted: true,
            reconciliationRequired: true,
            reference: "smoke-delete-operation-001"
          })
        });
        return;
      }
      unexpectedDeletionWorkerRequests++;
      await route.fulfill({
        status: 404,
        headers: workerCors,
        body: JSON.stringify({ error: "Unexpected Worker request blocked by signed-in deletion smoke test." })
      });
    });
  
    try {
      const deletionResponse = await deletionPage.goto(baseURL + "/", {
        waitUntil: "domcontentloaded",
        timeout: 60000
      });
      assert.ok(deletionResponse && deletionResponse.ok(), "Signed-in deletion smoke workspace returned HTTP " + deletionResponse?.status());
      await deletionPage.locator("#app").waitFor({ state: "visible", timeout: 20000 });
      assert.equal(await deletionPage.locator("#authScreen").isVisible(), false,
        "The preloaded synthetic Supabase session should enter the signed-in app without guest mode or real login");
      const deletionOnboardingSkip = deletionPage.locator("#onboardingSkip");
      if (await deletionOnboardingSkip.isVisible()) await deletionOnboardingSkip.click();
  
      await deletionPage.locator("#menuBtn").click();
      await deletionPage.locator('[data-view="settings"]').click();
      const deleteAccountRow = deletionPage.locator("#featureContent .feature-row").filter({ hasText: "Delete account" });
      await deleteAccountRow.waitFor({ state: "visible", timeout: 15000 });
      assert.equal(await deleteAccountRow.count(), 1, "A matching signed-in account should expose exactly one delete action");
      await deleteAccountRow.getByRole("button", { name: "Delete" }).click();
      await deletionPage.locator("#authScreen").waitFor({ state: "visible", timeout: 15000 });
      assert.equal(mockedDeletionCalls.length, 1, "The signed-in confirmation should issue one intercepted deletion request");
      assert.equal(mockedDeletionCalls[0].authorization, "Bearer " + syntheticAccessToken,
        "The deletion request should use the current synthetic Supabase access token");
      assert.equal(mockedDeletionCalls[0].payload.confirmation, "DELETE MY ACCOUNT",
        "The deletion request should send the exact confirmation phrase");
      assert.match(await deletionPage.locator("#authError").innerText(), /operation record needs reconciliation/i,
        "A confirmed deletion with pending bookkeeping should show the reconciliation warning");
      assert.match(await deletionPage.locator("#authError").innerText(), /smoke-delete-operation-001/,
        "The reconciliation warning should display its support reference");
  
      const deletionLocalState = await deletionPage.evaluate(userId => ({
        chats: localStorage.getItem("combinze_ai_squad_chats_v2_" + userId),
        projects: localStorage.getItem("combinze_projects_" + userId),
        memory: localStorage.getItem("combinze_squad_memory_" + userId),
        memoryEnabled: localStorage.getItem("combinze_squad_memory_enabled_" + userId),
        memoryMigrated: localStorage.getItem("combinze_squad_memory_migrated_" + userId),
        savedPrompts: localStorage.getItem("combinze_saved_prompts_" + userId),
        authSession: localStorage.getItem("sb-xijmhboevhtjqlirdsoc-auth-token"),
        guestMode: localStorage.getItem("combinze_guest_mode"),
        recentAccounts: JSON.parse(localStorage.getItem("combinze_recent_accounts_v2") || "[]")
      }), syntheticUserId);
      assert.equal(deletionLocalState.chats, null, "Confirmed deletion should clear account-scoped local chats");
      assert.equal(deletionLocalState.projects, null, "Confirmed deletion should clear account-scoped local projects");
      assert.equal(deletionLocalState.memory, null, "Confirmed deletion should clear account-scoped local memory");
      assert.equal(deletionLocalState.memoryEnabled, null, "Confirmed deletion should clear the account memory preference");
      assert.equal(deletionLocalState.memoryMigrated, null, "Confirmed deletion should clear the memory migration marker");
      assert.equal(deletionLocalState.savedPrompts, null, "Confirmed deletion should clear account-scoped saved prompts");
      assert.equal(deletionLocalState.guestMode, null, "Confirmed deletion should clear the guest-mode flag");
      assert.equal(deletionLocalState.authSession, null, "Confirmed deletion should clear the browser-local Supabase session");
      assert.deepEqual(deletionLocalState.recentAccounts, ["other_user"],
        "Confirmed deletion should remove only the deleted user's remembered identifiers");
      assert.deepEqual(unexpectedDeletionSupabaseRequests, [], "Signed-in deletion smoke test must not contact unmocked Supabase endpoints");
      assert.equal(unexpectedDeletionWorkerRequests, 0, "Signed-in deletion smoke test must not contact unmocked Worker endpoints");
      assert.deepEqual(deletionPageErrors, [], "Signed-in deletion smoke test should not report browser runtime errors");
    } finally {
      await deletionPage.close();
    }

  // Independently exercise each single-specialist route with isolated mock traffic.
  // This supplements the default Thinker and All Four collaboration scenarios above.
  const specialistPage = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true
  });
  const specialistRequests = [];
  const specialistPageErrors = [];
  const specialistUnexpectedWorkerRequests = [];
  specialistPage.on("pageerror", error => specialistPageErrors.push(error.message));
  await specialistPage.route("https://combinze-agent-router.reedyjhaddon.workers.dev/**", async route => {
    const request = route.request();
    const url = new URL(request.url());
    const corsHeaders = {
      "access-control-allow-origin": new URL(baseURL).origin,
      "access-control-allow-methods": "GET, POST, OPTIONS",
      "access-control-allow-headers": "Content-Type, Authorization",
      "content-type": "application/json",
      "vary": "Origin"
    };
    if (request.method() === "OPTIONS") {
      await route.fulfill({ status: 200, headers: corsHeaders, body: "" });
      return;
    }
    if (url.pathname === "/usage" && request.method() === "GET") {
      await route.fulfill({
        status: 200,
        headers: corsHeaders,
        body: JSON.stringify({ used: 0, limit: 20, resetAt: new Date(Date.now() + 3600000).toISOString() })
      });
      return;
    }
    if (url.pathname === "/chat" && request.method() === "POST") {
      const payload = request.postDataJSON();
      specialistRequests.push(payload);
      await route.fulfill({
        status: 200,
        headers: corsHeaders,
        body: JSON.stringify({ reply: "Isolated mock reply from " + payload.agent + "." })
      });
      return;
    }
    specialistUnexpectedWorkerRequests.push(request.method() + " " + url.pathname);
    await route.fulfill({
      status: 404,
      headers: corsHeaders,
      body: JSON.stringify({ error: "Unexpected request in isolated specialist test." })
    });
  });
  // Guest mode must not read or write account data during specialist routing tests.
  await specialistPage.route("https://xijmhboevhtjqlirdsoc.supabase.co/**", async route => {
    await route.fulfill({
      status: 503,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ error: "Supabase is blocked in the isolated guest specialist test." })
    });
  });
  try {
    const specialistResponse = await specialistPage.goto(baseURL + "/", {
      waitUntil: "domcontentloaded",
      timeout: 60000
    });
    assert.ok(specialistResponse && specialistResponse.ok(),
      `Specialist test workspace returned HTTP ${specialistResponse?.status()}`);
    await specialistPage.locator("#introGetStarted").click();
    await specialistPage.locator("#guestMode").waitFor({ state: "visible", timeout: 10000 });
    await specialistPage.locator("#guestMode").click();
    await specialistPage.locator("#app").waitFor({ state: "visible", timeout: 15000 });
    const specialistOnboardingSkip = specialistPage.locator("#onboardingSkip");
    if (await specialistOnboardingSkip.isVisible()) await specialistOnboardingSkip.click();
    await specialistPage.locator("#userInput").waitFor({ state: "visible" });

    for (const agent of ["creator", "researcher", "builder"]) {
      await specialistPage.locator("#menuBtn").click();
      await specialistPage.locator("#newChat").click();
      await specialistPage.locator("#specialistTrigger").click();
      const targetCheckbox = specialistPage.locator('#agentOptions input[value="' + agent + '"]');
      await targetCheckbox.check();
      for (const otherAgent of ["thinker", "creator", "researcher", "builder"]) {
        if (otherAgent === agent) continue;
        const otherCheckbox = specialistPage.locator('#agentOptions input[value="' + otherAgent + '"]');
        if (await otherCheckbox.isChecked()) await otherCheckbox.uncheck();
      }
      const selected = await specialistPage.locator("#agentOptions input:checked").evaluateAll(nodes =>
        nodes.map(node => node.value)
      );
      assert.deepEqual(selected, [agent], agent + " should be the only selected specialist");
      await specialistPage.locator("#specialistTrigger").click();

      const prompt = "Route this isolated test to " + agent + ".";
      const requestCountBefore = specialistRequests.length;
      await specialistPage.locator("#userInput").fill(prompt);
      await specialistPage.locator("#sendBtn").click();
      await specialistPage.locator("#messages .turn.assistant-turn .turn-text")
        .filter({ hasText: "Isolated mock reply from " + agent + "." })
        .waitFor({ state: "visible", timeout: 20000 });
      await specialistPage.waitForFunction(() => document.getElementById("sendBtn")?.disabled === false);
      assert.equal(specialistRequests.length, requestCountBefore + 1,
        agent + " should make exactly one isolated specialist request");
      assert.equal(specialistRequests.at(-1).agent, agent,
        "The chat request should be routed to " + agent);
      assert.equal(specialistRequests.at(-1).message, prompt,
        agent + " should receive the exact submitted prompt");
      const saved = await specialistPage.evaluate(title => {
        const chats = JSON.parse(localStorage.getItem("combinze_ai_squad_chats_v2") || "[]");
        return chats.find(chat => chat.title === title);
      }, prompt);
      assert.ok(saved, agent + " conversation should be saved locally");
      assert.equal(saved.messages.at(-1).agent, agent,
        agent + " reply should retain the correct specialist attribution");
    }
    assert.deepEqual(specialistUnexpectedWorkerRequests, [],
      "The single-specialist tests must not call any unexpected Worker routes");
    assert.deepEqual(specialistPageErrors, [],
      "The single-specialist tests must not produce browser runtime errors");
  } finally {
    await specialistPage.close();
  }

  // Exercise the admin feedback inbox with an authorized synthetic session and mocked APIs.
  // The test verifies the inbox uses the protected route and renders untrusted messages as text.
  const adminPage = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true
  });
  const adminPageErrors = [];
  const adminUnexpectedWorkerRequests = [];
  let adminFeedbackCalls = 0;
  let adminFeedbackAuthorization = "";
  const adminOrigin = new URL(baseURL).origin;
  const adminCors = {
    "access-control-allow-origin": adminOrigin,
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "Content-Type, Authorization, apikey, x-client-info",
    "access-control-max-age": "86400",
    "content-type": "application/json",
    "vary": "Origin"
  };
  const adminFeedbackMessage = '<img src=x onerror="window.__feedbackXss=1"> This must remain plain text.';
  adminPage.on("pageerror", error => adminPageErrors.push(error.message));
  await adminPage.route("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2", async route => {
    await route.fulfill({
      status: 200,
      headers: { "content-type": "application/javascript" },
      body: 'window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{access_token:"test-admin-access-token"}},error:null})}})};'
    });
  });
  await adminPage.route("https://xijmhboevhtjqlirdsoc.supabase.co/**", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: adminCors, body: "" });
      return;
    }
    if (url.pathname === "/rest/v1/app_control" && request.method() === "GET") {
      await route.fulfill({
        status: 200,
        headers: adminCors,
        body: JSON.stringify([{ emergency_shutdown: false }])
      });
      return;
    }
    await route.fulfill({
      status: 404,
      headers: adminCors,
      body: JSON.stringify({ error: "Unexpected Supabase request in isolated admin test." })
    });
  });
  await adminPage.route("https://combinze-agent-router.reedyjhaddon.workers.dev/**", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: adminCors, body: "" });
      return;
    }
    if (url.pathname === "/admin/overview" && request.method() === "GET") {
      await route.fulfill({
        status: 200,
        headers: adminCors,
        body: JSON.stringify({
          authorized: true,
          email: "admin@example.test",
          services: { ai: true, chatRateLimit: true, imageRateLimit: true },
          usage: { dailyLimitUsd: 1, estimatedUsd: 0, chatRequests: 0, imageRequests: 0, blockedRequests: 0 },
          notice: "Synthetic admin test."
        })
      });
      return;
    }
    if (url.pathname === "/admin/analytics" && request.method() === "GET") {
      await route.fulfill({
        status: 200,
        headers: adminCors,
        body: JSON.stringify({ summary: {}, days: [] })
      });
      return;
    }
    if (url.pathname === "/admin/product-analytics" && request.method() === "GET") {
      await route.fulfill({
        status: 200,
        headers: adminCors,
        body: JSON.stringify({ summary: {}, days: [] })
      });
      return;
    }
    if (url.pathname === "/admin/feedback" && request.method() === "GET") {
      adminFeedbackCalls += 1;
      adminFeedbackAuthorization = request.headers().authorization || "";
      await route.fulfill({
        status: 200,
        headers: adminCors,
        body: JSON.stringify({
          feedback: [{
            id: "synthetic-feedback-1",
            category: "bug",
            rating: 4,
            message: adminFeedbackMessage,
            created_at: Math.floor(Date.now() / 1000)
          }]
        })
      });
      return;
    }
    adminUnexpectedWorkerRequests.push(request.method() + " " + url.pathname);
    await route.fulfill({
      status: 404,
      headers: adminCors,
      body: JSON.stringify({ error: "Unexpected Worker request in isolated admin test." })
    });
  });
  try {
    const adminResponse = await adminPage.goto(baseURL + "/admin.html", {
      waitUntil: "domcontentloaded",
      timeout: 60000
    });
    assert.ok(adminResponse && adminResponse.ok(), `Admin page returned HTTP ${adminResponse?.status()}`);
    await adminPage.locator("#feedbackInboxStatus")
      .filter({ hasText: "Showing 1 of the most recent 50 submissions." })
      .waitFor({ state: "visible", timeout: 20000 });
    assert.equal(await adminPage.locator(".feedback-message").first().textContent(), adminFeedbackMessage,
      "Admin feedback messages should be rendered as literal text");
    assert.equal(await adminPage.locator("#feedbackRows img").count(), 0,
      "Untrusted feedback must not create executable HTML elements");
    assert.equal(await adminPage.locator("#feedbackRows .feedback-item-category").first().textContent(), "BUG");
    assert.equal(adminFeedbackCalls, 1, "The admin inbox should request feedback once after admin authorization");
    assert.equal(adminFeedbackAuthorization, "Bearer test-admin-access-token",
      "The admin inbox must send the signed-in session token");
    assert.deepEqual(adminUnexpectedWorkerRequests, [],
      "The admin inbox test should not call unexpected Worker routes");
    const adminDimensions = await adminPage.evaluate(() => ({
      viewport: window.innerWidth,
      document: document.documentElement.scrollWidth
    }));
    assert.ok(adminDimensions.document <= adminDimensions.viewport + 1,
      `Admin feedback inbox should not overflow a phone viewport: ${JSON.stringify(adminDimensions)}`);
    assert.deepEqual(adminPageErrors, [], "Admin feedback inbox produced browser runtime errors");
  } finally {
    await adminPage.close();
  }

  console.log("Browser smoke checks passed: intro/auth/guest entry; mocked specialist and All Four collaboration; chat rename/search/switch/clear/delete; Enter/Shift+Enter and multiline persistence; mocked image validation/generation/retry; guest memory and Saved Prompts; feedback and Projects CRUD; attachment preview/validation/send/persistence; guest backup export/import/cancel/unsupported/size-limit handling; phone/tablet/desktop layouts; mocked responsive status checks and responsive support page; signed-in synthetic account deletion and account-scoped local cleanup; no uncaught page errors.");
} finally {
  await browser.close();
}
