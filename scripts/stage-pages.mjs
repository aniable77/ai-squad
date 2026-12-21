import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const PUBLIC_FILES = [
  "index.html",
  "admin.html",
  "status.html",
  "support.html",
  "sw.js",
  "manifest.webmanifest",
  "icon.svg",
  "robots.txt",
  "sitemap.xml"
];

const output = resolve("dist");
rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });

for (const file of PUBLIC_FILES) {
  const source = resolve(file);
  if (!existsSync(source)) {
    throw new Error(`Required Pages file is missing: ${file}`);
  }
  const destination = resolve(output, file);
  mkdirSync(dirname(destination), { recursive: true });
  if (file === "index.html") {
    const token = process.env.POSTHOG_PROJECT_TOKEN || "";
    const apiHost = process.env.POSTHOG_API_HOST || "";
    const html = readFileSync(source, "utf8")
      .replaceAll("__COMBINZE_POSTHOG_TOKEN__", token)
      .replaceAll("__COMBINZE_POSTHOG_API_HOST__", apiHost);
    writeFileSync(destination, html);
  } else {
    copyFileSync(source, destination);
  }
}

console.log(`Prepared GitHub Pages artifact with ${PUBLIC_FILES.length} explicitly allowlisted files.`);
