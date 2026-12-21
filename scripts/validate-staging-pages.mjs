import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve("dist-staging");
const requiredFiles = [
  "index.html",
  "admin.html",
  "status.html",
  "support.html",
  "sw.js",
  "manifest.webmanifest",
  "icon.svg"
];
const htmlFiles = ["index.html", "admin.html", "status.html", "support.html"];

assert.ok(existsSync(root), "dist-staging must exist before validation");
for (const file of requiredFiles) {
  assert.ok(existsSync(resolve(root, file)), "Staging artifact is missing " + file);
}

const productionMarkers = [
  "https://xijmhboevhtjqlirdsoc.supabase.co",
  "sb_publishable_gIJWfjFpcTjwjDSmKiy3-Q_zqsMbJA-",
  "https://combinze-agent-router.reedyjhaddon.workers.dev",
  "https://aniable77.github.io"
];

for (const file of htmlFiles) {
  const html = readFileSync(resolve(root, file), "utf8");
  for (const marker of productionMarkers) {
    assert.ok(!html.includes(marker), file + " contains a production endpoint or Pages URL");
  }
  assert.match(
    html,
    /<meta\s+name=["']robots["']\s+content=["']noindex,nofollow["']/i,
    file + " must explicitly be noindex,nofollow"
  );
  const title = html.match(/<title>([^<]*)<\/title>/i);
  assert.ok(title && title[1].startsWith("[STAGING]"),
    file + " title must visibly identify the staging build");
  assert.doesNotMatch(html, /<link\s+rel=["']canonical["']/i, file + " must not carry a production canonical URL");
  assert.doesNotMatch(html, /<meta\s+property=["']og:url["']/i, file + " must not carry a production Open Graph URL");
}

const index = readFileSync(resolve(root, "index.html"), "utf8");
assert.ok(index.includes('const token = "__COMBINZE_POSTHOG_TOKEN__";'),
  "Staging artifact must not inject a PostHog project token");
assert.ok(index.includes('const apiHost = "__COMBINZE_POSTHOG_API_HOST__";'),
  "Staging artifact must keep the PostHog host placeholder so analytics initialization fails closed");
assert.ok(index.includes("https://dkpxnlfzmpbszodjfljl.supabase.co"),
  "Staging app must use the dedicated staging Supabase project");
assert.ok(index.includes("sb_publishable_FmMhv0H6a_qlLj2EuQwaCQ_t7_5U56l"),
  "Staging app must use the staging project's publishable key");
assert.ok(index.includes("https://combinze-chat-staging.reedyjhaddon.workers.dev"),
  "Staging app must use the isolated chat Worker");

const serviceWorker = readFileSync(resolve(root, "sw.js"), "utf8");
assert.ok(serviceWorker.includes('const CACHE="combinze-staging-shell-v31";'),
  "Staging service worker must use an isolated cache namespace");
assert.ok(!serviceWorker.includes('const CACHE="combinze-shell-v31";'),
  "Staging service worker must not reuse the production cache namespace");
for (const marker of productionMarkers) {
  assert.ok(!serviceWorker.includes(marker), "Staging service worker contains a production endpoint");
}

const manifest = readFileSync(resolve(root, "manifest.webmanifest"), "utf8");
assert.match(manifest, /"name"\s*:\s*"Combinze Staging"/,
  "Staging PWA manifest must be clearly marked as staging");
assert.match(manifest, /"short_name"\s*:\s*"Combinze Staging"/,
  "Staging PWA short name must be clearly marked as staging");

console.log("Isolated staging Pages artifact validated: 7 files, 4 noindex HTML pages, staging-only Supabase/Worker endpoints, no production URLs.");
