import { copyFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";

const PUBLIC_FILES = [
  "index.html",
  "admin.html",
  "status.html",
  "support.html",
  "sw.js",
  "manifest.webmanifest",
  "icon.svg"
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
  copyFileSync(source, destination);
}

console.log(`Prepared GitHub Pages artifact with ${PUBLIC_FILES.length} explicitly allowlisted files.`);
