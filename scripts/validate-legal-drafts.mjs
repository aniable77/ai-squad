import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const requiredDrafts = [
  "PRIVACY_POLICY_DRAFT.md",
  "TERMS_OF_SERVICE_DRAFT.md",
  "PRIVACY_TERMS_REVIEW_CHECKLIST.md"
];

for (const file of requiredDrafts) {
  const path = resolve(file);
  assert.ok(existsSync(path), `Required internal review file is missing: ${file}`);
  const content = readFileSync(path, "utf8");
  assert.ok(
    content.slice(0, 500).includes("NOT APPROVED FOR PUBLICATION") ||
      content.slice(0, 500).includes("NOT FOR PUBLICATION"),
    `${file} must retain an explicit internal-only / not-for-publication banner`
  );
}

for (const file of ["PRIVACY_POLICY_DRAFT.md", "TERMS_OF_SERVICE_DRAFT.md"]) {
  const content = readFileSync(resolve(file), "utf8");
  assert.match(content, /\[REQUIRED/i, `${file} must retain unresolved operator/legal placeholders until approval`);
}

const stagingSource = readFileSync(resolve("scripts/stage-pages.mjs"), "utf8");
const allowlist = stagingSource.match(/const PUBLIC_FILES = \[([\s\S]*?)\];/);
assert.ok(allowlist, "Could not find the explicit Pages public-file allowlist");

for (const file of requiredDrafts) {
  assert.ok(
    !allowlist[1].includes(file),
    `Internal legal review file must not enter the Pages allowlist: ${file}`
  );
  assert.ok(
    !existsSync(resolve("dist", file)),
    `Internal legal review file unexpectedly exists in the staged Pages artifact: ${file}`
  );
}

for (const file of ["index.html", "admin.html", "status.html", "support.html"]) {
  const source = readFileSync(resolve(file), "utf8");
  for (const draft of requiredDrafts) {
    assert.ok(
      !source.includes(draft),
      `Public source ${file} must not link to or expose internal review file ${draft}`
    );
  }
}

console.log("Legal draft guard passed: review files remain marked internal and excluded from the staged Pages artifact.");
