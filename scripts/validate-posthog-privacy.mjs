import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync("index.html", "utf8");
const stage = readFileSync("scripts/stage-pages.mjs", "utf8");
const deploy = readFileSync(".github/workflows/deploy-pages.yml", "utf8");
const fail = message => { throw new Error("PostHog privacy validation failed: " + message); };

if (!html.includes('const token = "__COMBINZE_POSTHOG_TOKEN__";')) {
  fail("the project token must be injected at build time, not committed");
}
if (!html.includes('const apiHost = "__COMBINZE_POSTHOG_API_HOST__";')) {
  fail("the regional ingestion host must be injected at build time, not hard-coded");
}
const guardStart = html.indexOf("if (!token");
const guardReturn = html.indexOf("return;", guardStart);
const guard = guardStart >= 0 && guardReturn >= 0
  ? html.slice(guardStart, guardReturn + "return;".length)
  : "";
if (!guard.includes('token.startsWith("__")') ||
    !guard.includes('token.includes("PLACEHOLDER")') ||
    !guard.includes("!apiHost") ||
    !guard.includes('apiHost.startsWith("__")') ||
    !guard.includes("test(apiHost)")) {
  fail("PostHog must fail closed unless both token and a valid HTTPS host are configured");
}
const guardIndex = html.indexOf('if (!token || token.startsWith("__")');
const initIndex = html.indexOf("posthog.init(token");
if (guardIndex < 0 || initIndex < 0 || guardIndex > initIndex ||
    !html.slice(guardIndex, initIndex).includes("return;")) {
  fail("the missing-configuration guard must return before loading or initializing PostHog");
}
const lazyInitStart = html.indexOf("window.combinzeInitPostHog = function ()");
const lazyInitEnd = html.indexOf('\n  };', lazyInitStart);
const lazyInit = lazyInitStart >= 0 && lazyInitEnd > lazyInitStart
  ? html.slice(lazyInitStart, lazyInitEnd)
  : "";
const consentLoadGuard = lazyInit.indexOf('window.combinzeGetAnalyticsConsent() !== "granted"');
const scriptCreateOffset = lazyInit.indexOf('t.createElement("script")');
const posthogInitOffset = lazyInit.indexOf("posthog.init(token");
if (lazyInitStart < 0 || lazyInitEnd < 0 ||
    initIndex < lazyInitStart || initIndex > lazyInitEnd ||
    consentLoadGuard < 0 || scriptCreateOffset < 0 || posthogInitOffset < 0 ||
    consentLoadGuard > scriptCreateOffset ||
    !lazyInit.includes("window.__COMBINZE_POSTHOG_INITIALIZING")) {
  fail("the third-party SDK asset must not be requested until an explicit or previously saved analytics grant exists");
}
const consentInitStart = html.indexOf("async function setAnalyticsConsent");
const consentInitEnd = html.indexOf("function showAnalyticsConsentIfNeeded", consentInitStart);
const consentInit = consentInitStart >= 0 && consentInitEnd > consentInitStart
  ? html.slice(consentInitStart, consentInitEnd)
  : "";
if (!consentInit.includes('if (choice === "granted")') ||
    !consentInit.includes("window.combinzeInitPostHog?.()") ||
    !html.includes('if (window.COMBINZE_ANALYTICS_AVAILABLE && getAnalyticsConsent() === "granted") {\n  window.combinzeInitPostHog?.();')) {
  fail("the SDK asset must load only after a current explicit or previously saved analytics grant");
}
if (html.includes("https://us.i.posthog.com") || html.includes("https://eu.i.posthog.com")) {
  fail("regional PostHog hosts must not be hard-coded in the public HTML source");
}
if (!html.includes("api_host: apiHost") || !html.includes("autocapture: false")) {
  fail("the SDK must use the injected host and keep DOM autocapture disabled");
}
const consentDescriptionStart = html.indexOf('id="analyticsConsentDescription">');
const consentDescriptionEnd = html.indexOf("</p>", consentDescriptionStart);
const consentDescription = consentDescriptionStart >= 0 && consentDescriptionEnd > consentDescriptionStart
  ? html.slice(consentDescriptionStart, consentDescriptionEnd)
  : "";
if (!consentDescription.includes("When you allow optional analytics, your browser loads the PostHog SDK from PostHog\'s asset host.") ||
    !consentDescription.includes("page visits") ||
    !consentDescription.includes("page-exit activity") ||
    !consentDescription.includes("Performance measurements and session recordings are currently off.") ||
    !consentDescription.includes("PostHog receives your IP address with these requests") ||
    !consentDescription.includes("discard the raw client IP before storing events") ||
    !consentDescription.includes("infer approximate location") ||
    !consentDescription.includes("enabled GeoIP transformation") ||
    !consentDescription.includes("postal code") ||
    !consentDescription.includes("coordinates with an accuracy radius") ||
    !consentDescription.includes("timezone") ||
    consentDescription.includes("performance measurements,")) {
  fail("the analytics consent notice must disclose the post-grant SDK asset request, page-exit capture, disabled capture paths, and IP anonymization setting");
}
if (!html.includes("enable_recording_console_log: false") ||
    !html.includes("logs: { captureConsoleLogs: false }")) {
  fail("browser console-log capture must be explicitly disabled in both SDK paths");
}
if (!html.includes("capture_pageview: false") ||
    !html.includes("capture_pageleave: true") ||
    !html.includes("capture_performance: false")) {
  fail("pageviews must be emitted manually only after consent; pageleave is retained and automatic performance/Web Vitals capture must stay disabled");
}
const consentStart = html.indexOf("async function setAnalyticsConsent");
const consentEnd = html.indexOf("function showAnalyticsConsentIfNeeded", consentStart);
const consentHandler = consentStart >= 0 && consentEnd > consentStart
  ? html.slice(consentStart, consentEnd)
  : "";
const denialReset = consentHandler.indexOf("window.posthog.reset()");
const denialOptOut = consentHandler.indexOf("window.posthog.opt_out_capturing()");
if (denialReset < 0 || denialOptOut < 0 || denialReset > denialOptOut) {
  fail("withdrawing consent must reset identity first, then persist the opt-out choice");
}
const signedOutStart = html.indexOf('} else if (event === "SIGNED_OUT") {');
const signedOutEnd = html.indexOf("\n});", signedOutStart);
const signedOutHandler = signedOutStart >= 0 && signedOutEnd > signedOutStart
  ? html.slice(signedOutStart, signedOutEnd)
  : "";
const savedConsentSnapshot = signedOutHandler.indexOf("const savedConsent = getAnalyticsConsent()");
const signOutReset = signedOutHandler.indexOf("window.posthog.reset()");
const signOutOptIn = signedOutHandler.indexOf("window.posthog.opt_in_capturing({ captureEventName: false })");
const signOutOptOut = signedOutHandler.indexOf("window.posthog.opt_out_capturing()");
if (savedConsentSnapshot < 0 || signOutReset < 0 ||
    savedConsentSnapshot > signOutReset ||
    !signedOutHandler.includes('savedConsent === "granted"') ||
    signOutOptIn < signOutReset || signOutOptOut < signOutReset) {
  fail("sign-out must snapshot consent, reset identity, then reapply the saved analytics consent choice");
}
const urlSanitizerStart = html.indexOf("before_send: function (event)");
const urlSanitizerEnd = html.indexOf("loaded: function", urlSanitizerStart);
const urlSanitizer = urlSanitizerStart >= 0 && urlSanitizerEnd > urlSanitizerStart
  ? html.slice(urlSanitizerStart, urlSanitizerEnd)
  : "";
if (!html.includes("enable_recording_console_log: false") ||
    !html.includes("logs: { captureConsoleLogs: false }") ||
    !html.includes("disable_capture_url_hashes: true") ||    !urlSanitizer.includes('"$current_url"') ||
    !urlSanitizer.includes('"$initial_current_url"') ||
    !urlSanitizer.includes('"$session_entry_url"') ||
    !urlSanitizer.includes('"$referrer"') ||
    !urlSanitizer.includes('"$initial_referrer"') ||
    !urlSanitizer.includes('url.search = ""') ||
    !urlSanitizer.includes('url.hash = ""') ||
    !urlSanitizer.includes("delete properties[name]") ||
    !urlSanitizer.includes("return { ...event, properties }")) {
  fail("analytics URL properties must be scrubbed of query strings and fragments before send");
}
if (!html.includes("let analyticsConsentRuntimeOverride = null;") ||
    !html.includes('return stored === "granted" || stored === "denied" ? stored : "pending";') ||
    !html.includes('analyticsConsentRuntimeOverride = "denied";') ||
    !html.includes("localStorage.removeItem(ANALYTICS_CONSENT_KEY)")) {
  fail("consent must fail closed if storage cannot persist a denial or reads an invalid value");
}
const beforeSendStart = html.indexOf("before_send: function (event)");
const beforeSendEnd = html.indexOf("loaded: function", beforeSendStart);
const beforeSendConsentGuard = beforeSendStart >= 0 && beforeSendEnd > beforeSendStart
  ? html.slice(beforeSendStart, beforeSendEnd)
  : "";
if (!beforeSendConsentGuard.includes('window.combinzeGetAnalyticsConsent() !== "granted"') ||
    !beforeSendConsentGuard.includes("return null;")) {
  fail("new analytics captures after consent withdrawal must be dropped before entering the event queue");
}

if (!html.includes("opt_out_capturing_by_default: true") ||
    !html.includes("opt_out_persistence_by_default: true") ||
    !html.includes("advanced_disable_flags: true") ||
    !html.includes("window.combinzeCaptureAnalyticsPageviewOnce") ||
    !html.includes("window.__COMBINZE_POSTHOG_PAGEVIEW_SENT") ||
    !html.includes("PostHog receives your IP address with these requests") ||
    !html.includes("discard the raw client IP before storing events") ||
    !html.includes("infer approximate location") ||
    !html.includes("enabled GeoIP transformation") ||
    !html.includes("postal code") ||
    !html.includes("coordinates with an accuracy radius") ||
    !html.includes("timezone") ||
    !html.includes('const ANALYTICS_CONSENT_KEY = "combinze_analytics_consent_v1";') ||
    !html.includes("localStorage.getItem(ANALYTICS_CONSENT_KEY)") ||
    !html.includes('client.opt_in_capturing({ captureEventName: false })') ||
    !html.includes("window.posthog.opt_in_capturing({ captureEventName: false })") ||
    !html.includes("window.posthog.opt_out_capturing()") ||
    !html.includes('getAnalyticsConsent() === "granted"') ||
    !html.includes('id="analyticsConsentBanner"') ||
    !html.includes('id="analyticsAllowButton"') ||
    !html.includes('id="analyticsDenyButton"') ||
    !html.includes('row("Optional analytics"')) {
  fail("analytics must remain opted out until a clear user choice, and Settings must allow the choice to be changed");
}
if (!html.includes('capture("$pageview")')) {
  fail("a pageview should only be sent after consent is granted");
}

if (/startSessionRecording|stopSessionRecording|sessionRecording|recording\.start/i.test(html)) {
  fail("session recording must not be enabled in the frontend source");
}
if (!html.includes("posthog.identify(session.user.id)") ||
    !html.includes('posthog.reset()') ||
    !html.includes('session?.user?.id && getAnalyticsConsent() === "granted"')) {
  fail("signed-in identity must be reset when the user signs out");
}
if (!stage.includes('process.env.POSTHOG_PROJECT_TOKEN') ||
    !stage.includes('process.env.POSTHOG_API_HOST') ||
    !stage.includes('"__COMBINZE_POSTHOG_API_HOST__"')) {
  fail("Pages staging must inject both PostHog environment values");
}
if (!deploy.includes("POSTHOG_PROJECT_TOKEN: ${{ secrets.POSTHOG_PROJECT_TOKEN }}") ||
    !deploy.includes("POSTHOG_API_HOST: ${{ vars.POSTHOG_API_HOST }}")) {
  fail("Pages deployment must use the project-token secret and the host repository variable");
}

const captureMatches = [...html.matchAll(/(?:window\.)?posthog\.capture\(\s*["']([^"']+)["']([\s\S]*?)\);/g)];
if (!captureMatches.length) fail("the existing product metadata events could not be found");
for (const eventName of [
  "combinze_login_completed",
  "combinze_chat_submission_started",
  "combinze_image_generation_requested"
]) {
  const callIndex = html.indexOf('window.posthog.capture("' + eventName + '"');
  const consentCheck = callIndex >= 0
    ? html.lastIndexOf('getAnalyticsConsent() === "granted"', callIndex)
    : -1;
  if (callIndex < 0 || consentCheck < 0 ||
      html.slice(consentCheck, callIndex).includes("}")) {
    fail("custom analytics event " + eventName + " must be explicitly gated on current granted consent");
  }
}
const allowedEvents = new Set([
  "$pageview",
  "combinze_login_completed",
  "combinze_chat_submission_started",
  "combinze_image_generation_requested"
]);
const allowedProperties = new Set(["method", "specialist_count", "has_attachments", "maker_mode"]);
for (const match of captureMatches) {
  const event = match[1];
  const args = match[2];
  if (!allowedEvents.has(event)) fail("unreviewed custom event: " + event);
  const propertyKeys = [...args.matchAll(/([a-zA-Z_][a-zA-Z0-9_]*)\s*:/g)].map(x => x[1]);
  for (const key of propertyKeys) {
    if (!allowedProperties.has(key)) fail("unreviewed property '" + key + "' on " + event);
  }
  if (/\b(message|prompt|content|email|password|attachmentData|fileData|base64|ip_address|authorization)\s*:/i.test(args)) {
    fail("a custom event appears to include user content or credentials");
  }
}

console.log("PostHog guard validated: build-time token/host injection, fail-closed SDK init, no DOM autocapture/session recording, and limited metadata-only custom events.");
