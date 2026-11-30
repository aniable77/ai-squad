import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";

const html = readFileSync("index.html", "utf8");
const manifest = JSON.parse(readFileSync("manifest.webmanifest", "utf8"));
const sw = readFileSync("sw.js", "utf8");

if (!/<meta[^>]+name=["']viewport["']/i.test(html)) throw new Error("Missing mobile viewport");
if (!/serviceWorker\.register/.test(html)) throw new Error("Service worker registration is missing");

const scripts = [...html.matchAll(/<script\\b([^>]*)>([\\s\\S]*?)<\\/script>/gi)]
  .filter(([, attrs, body]) => !/\\bsrc\\s*=/.test(attrs) && body.trim());
if (!scripts.length) throw new Error("No inline application scripts found");

scripts.forEach(([ , attrs, body ], index) => {
  const isModule = /\\btype=["']module["']/i.test(attrs);
  const file = `/tmp/combinze-inline-${index}.${isModule ? "mjs" : "js"}`;
  writeFileSync(file, body);
  const check = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
  if (check.status !== 0) {
    process.stderr.write(check.stderr || check.stdout);
    throw new Error(`JavaScript syntax check failed for inline script ${index + 1}`);
  }
});

const cacheAssets = [...sw.matchAll(/const CORE=\\[([\\s\\S]*?)\\]/)][0]?.[1] || "";
const assets = [...cacheAssets.matchAll(/["'](\\.\\/[^"']+)["']/g)].map(match => match[1]);
for (const asset of assets) {
  const path = asset.replace(/^\\.\\//, "");
  if (!existsSync(path)) throw new Error(`Service worker precache asset is missing: ${path}`);
}
for (const icon of manifest.icons || []) {
  const path = icon.src.replace(/^\\.\\//, "");
  if (!existsSync(path)) throw new Error(`Manifest icon is missing: ${path}`);
}

console.log(`Validated ${scripts.length} inline script(s), manifest JSON, mobile viewport, and ${assets.length} precache asset(s).`);
