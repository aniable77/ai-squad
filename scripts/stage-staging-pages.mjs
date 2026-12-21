import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from "node:fs";
import { dirname, resolve } from "node:path";

const STAGING_SUPABASE_URL = "https://dkpxnlfzmpbszodjfljl.supabase.co";
const PRODUCTION_SUPABASE_URL = "https://xijmhboevhtjqlirdsoc.supabase.co";
const PRODUCTION_SUPABASE_KEY = "sb_publishable_gIJWfjFpcTjwjDSmKiy3-Q_zqsMbJA-";
const PRODUCTION_WORKER_URL = "https://combinze-agent-router.reedyjhaddon.workers.dev";
const STAGING_WORKER_URL = "https://combinze-chat-staging.reedyjhaddon.workers.dev";

const supabaseUrl = String(process.env.COMBINZE_STAGING_SUPABASE_URL || "").trim().replace(/\/+$/, "");
const supabaseKey = String(process.env.COMBINZE_STAGING_SUPABASE_PUBLISHABLE_KEY || "").trim();
const workerUrl = String(process.env.COMBINZE_STAGING_WORKER_URL || "").trim().replace(/\/+$/, "");

if (supabaseUrl !== STAGING_SUPABASE_URL) {
  throw new Error("Staging build requires the dedicated combinze-staging Supabase URL.");
}
if (!supabaseKey.startsWith("sb_publishable_") || supabaseKey === PRODUCTION_SUPABASE_KEY) {
  throw new Error("Staging build requires the staging project's publishable key, not a production key.");
}
if (workerUrl !== STAGING_WORKER_URL) {
  throw new Error("Staging build requires the dedicated combinze-chat-staging Worker URL.");
}

const PUBLIC_FILES = [
  "index.html",
  "admin.html",
  "status.html",
  "support.html",
  "sw.js",
  "manifest.webmanifest",
  "icon.svg"
];
const HTML_FILES = new Set(["index.html", "admin.html", "status.html", "support.html"]);
const output = resolve("dist-staging");
rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });

for (const file of PUBLIC_FILES) {
  const source = resolve(file);
  if (!existsSync(source)) {
    throw new Error(`Required staging file is missing: ${file}`);
  }
  const destination = resolve(output, file);
  mkdirSync(dirname(destination), { recursive: true });
  if (!HTML_FILES.has(file)) {
    if (file === "sw.js") {
      const serviceWorker = readFileSync(source, "utf8");
      const productionCache = 'const CACHE="combinze-shell-v31";';
      if (!serviceWorker.includes(productionCache)) {
        throw new Error("Expected production service-worker cache version was not found.");
      }
      const stagingServiceWorker = serviceWorker.replace(
        productionCache,
        'const CACHE="combinze-staging-shell-v31";'
      );
      writeFileSync(destination, stagingServiceWorker, "utf8");
    } else {
      copyFileSync(source, destination);
    }
    continue;
  }

  let html = readFileSync(source, "utf8");
  html = html
    .replaceAll(PRODUCTION_SUPABASE_URL, supabaseUrl)
    .replaceAll(PRODUCTION_SUPABASE_KEY, supabaseKey)
    .replaceAll(PRODUCTION_WORKER_URL, workerUrl);

  html = html.replace(/<title>([\\s\\S]*?)<\\/title>/i, (_match, title) =>
    "<title>[STAGING] " + title + "</title>"
  );
  html = html.replace(
    /<meta\\s+name=["']apple-mobile-web-app-title["'][^>]*>/i,
    '<meta name="apple-mobile-web-app-title" content="Combinze Staging">'
  );

  if (html.includes(PRODUCTION_SUPABASE_URL) ||
      html.includes(PRODUCTION_SUPABASE_KEY) ||
      html.includes(PRODUCTION_WORKER_URL)) {
    throw new Error(`Production Supabase or Worker configuration remains in staging artifact: ${file}`);
  }

  // Keep staging previews out of search results and avoid canonicalising them
  // to the production Pages URL.
  const robotsTag = '<meta name="robots" content="noindex,nofollow">';
  if (/<meta\s+name=["']robots["'][^>]*>/i.test(html)) {
    html = html.replace(/<meta\s+name=["']robots["'][^>]*>/i, robotsTag);
  } else {
    html = html.replace(/<head([^>]*)>/i, "<head$1>" + robotsTag);
  }
  html = html.replace(/<link\s+rel=["']canonical["'][^>]*>/i, "");
  html = html.replace(/<meta\s+property=["']og:url["'][^>]*>/i, "");
  html = html.replace(/"url"\s*:\s*"https:\/\/aniable77\.github\.io\/ai-squad\/?",?/g, "");

  if (html.includes("https://aniable77.github.io/ai-squad") ||
      html.includes("https://aniable77.github.io")) {
    throw new Error("Production Pages origin remains in staging artifact: " + file);
  }
  writeFileSync(destination, html, "utf8");
}

const manifest = readFileSync(resolve("manifest.webmanifest"), "utf8")
  .replaceAll("Combinze", "Combinze Staging")
  .replaceAll("combinze", "combinze-staging");
writeFileSync(resolve(output, "manifest.webmanifest"), manifest, "utf8");

console.log(
  `Prepared isolated staging preview with ${PUBLIC_FILES.length} files. Production Supabase and Worker endpoints are absent from staging HTML.`
);
