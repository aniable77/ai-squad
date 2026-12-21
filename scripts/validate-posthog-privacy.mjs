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
if (html.includes("https://us.i.posthog.com") || html.includes("https://eu.i.posthog.com")) {
  fail("regional PostHog hosts must not be hard-coded in the public HTML source");
}
if (!html.includes("api_host: apiHost") || !html.includes("autocapture: false")) {
  fail("the SDK must use the injected host and keep DOM autocapture disabled");
}
if (!html.includes("capture_pageview: true") ||
    !html.includes("capture_pageleave: true") ||
    !html.includes("capture_performance: { web_vitals: true }")) {
  fail("only the approved pageview/pageleave/Web Vitals baseline should be enabled");
}
if (/startSessionRecording|stopSessionRecording|sessionRecording|recording\.start/i.test(html)) {
  fail("session recording must not be enabled in the frontend source");
}
if (!html.includes("posthog.identify(session.user.id)") || !html.includes('posthog.reset()')) {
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
const allowedEvents = new Set([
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
