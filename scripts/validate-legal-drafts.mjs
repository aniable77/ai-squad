import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const requiredDrafts = [
  "PRIVACY_POLICY_DRAFT.md",
  "TERMS_OF_SERVICE_DRAFT.md",
  "PRIVACY_TERMS_REVIEW_CHECKLIST.md",
  "PRIVACY_TERMS_OPERATOR_HANDOFF.md"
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

// Keep the documents clearly marked as drafts, but do not require placeholder
// tokens forever: the responsible operator must be able to complete the fields
// while the documents remain unpublished and unapproved.
for (const file of ["PRIVACY_POLICY_DRAFT.md", "TERMS_OF_SERVICE_DRAFT.md"]) {
  const content = readFileSync(resolve(file), "utf8");
  assert.ok(
    content.includes("DRAFT ONLY — NOT APPROVED FOR PUBLICATION OR EFFECTIVE USE"),
    `${file} must remain visibly unapproved until the separate sign-off and release gates are complete`
  );
  assert.ok(
    content.includes("Publication checklist"),
    `${file} must keep its publication checklist`
  );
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

const publicHtmlFiles = [...allowlist[1].matchAll(/"([^"]+\.html)"/g)].map((match) => match[1]);
assert.ok(publicHtmlFiles.length > 0, "The Pages allowlist must contain at least one public HTML entry point");

for (const file of publicHtmlFiles) {
  const source = readFileSync(resolve(file), "utf8");
  for (const draft of requiredDrafts) {
    assert.ok(
      !source.includes(draft),
      `Public source ${file} must not link to or expose internal review file ${draft}`
    );
  }
}

console.log("Legal draft guard passed: review files remain marked internal and excluded from the staged Pages artifact.");

const policyDraft = readFileSync(resolve("PRIVACY_POLICY_DRAFT.md"), "utf8");
const handoffDraft = readFileSync(resolve("PRIVACY_TERMS_OPERATOR_HANDOFF.md"), "utf8");
const checklistDraft = readFileSync(resolve("PRIVACY_TERMS_REVIEW_CHECKLIST.md"), "utf8");
assert.ok(
  policyDraft.includes("Export loaded chats & projects") &&
    policyDraft.includes("should be described as a comprehensive account-level access/export process") &&
    handoffDraft.includes("does not wait for a new cloud sync") &&
    handoffDraft.includes("saved Squad memories, feedback, provider logs, and backups") &&
    checklistDraft.includes("do not constitute a comprehensive account/provider export"),
  "Privacy review documents must accurately describe the limited browser-workspace export and keep full account export as an open workflow"
);

const termsDraft = readFileSync(resolve("TERMS_OF_SERVICE_DRAFT.md"), "utf8");

assert.ok(
  termsDraft.includes("Internal beta account-enrollment note — not a public promise") &&
    termsDraft.includes("new username/password account creation is paused in both the browser UI") &&
    termsDraft.includes("Existing username/password sign-in remains implemented") &&
    termsDraft.includes("provider activation and successful OAuth acceptance must be tested"),
  "Terms review draft must preserve the proposed-only beta enrollment facts and provider-verification caveat"
);

const privacyNotice = readFileSync(resolve("PRIVACY_POLICY_DRAFT.md"), "utf8");
const reviewChecklist = readFileSync(resolve("PRIVACY_TERMS_REVIEW_CHECKLIST.md"), "utf8");
const operatorHandoff = readFileSync(resolve("PRIVACY_TERMS_OPERATOR_HANDOFF.md"), "utf8");

assert.ok(
  privacyNotice.includes("Historical consent-first analytics implementation — superseded snapshot"),
  "Older analytics notes must be clearly marked as historical and superseded"
);
assert.ok(
  privacyNotice.includes("deferred-asset implementation") &&
    privacyNotice.includes("no PostHog SDK asset, event, or feature-flag request") &&
    privacyNotice.includes("historical snapshots") &&
    privacyNotice.includes("GeoIP enrichment may use the incoming IP before it is discarded"),
  "The Privacy Notice review record must describe current consent-gated asset behavior and PostHog IP/GeoIP processing"
);
assert.ok(
  reviewChecklist.includes("Post-grant provider request") &&
    reviewChecklist.includes("GeoIP transformation state") &&
    !reviewChecklist.includes("pre-choice SDK asset request") &&
    reviewChecklist.includes("capture_pageleave: true") &&
    privacyNotice.includes("page-leave (`$pageleave`) events") &&
    operatorHandoff.includes("page-leave (`$pageleave`) events"),
  "The review checklist must describe post-consent page-leave capture and must not describe the previous pre-choice SDK request as current"
);
for (const heading of [
  "## 1. Operator and contact",
  "## 2. Audience and eligibility",
  "## 3. Product data and providers",
  "## 4. Analytics decision",
  "## 5. User rights, retention, and deletion",
  "## 6. User content and AI output",
  "## 7. Payments",
  "## 8. Safety, complaints, and service enforcement",
  "## 9. Changes, acceptance, and approval",
  "## 10. Sign-off record"
]) {
  assert.ok(operatorHandoff.includes(heading), "Operator handoff is missing section: " + heading);
}

assert.ok(
  operatorHandoff.includes("GeoIP transformation state and whether it is needed") &&
    operatorHandoff.includes("Is approximate location enrichment needed for this beta?"),
  "Operator handoff must capture the GeoIP location-processing decision"
);

assert.ok(
  privacyNotice.includes("Historical GeoIP v1 source-log finding") &&
    privacyNotice.includes("superseded version 1") &&
    privacyNotice.includes("version 2") &&
    privacyNotice.includes("contains zero source-level `print(...)` calls") &&
    handoffDraft.includes("Historical GeoIP v1 source-log finding — resolved in active v2") &&
    handoffDraft.includes("active `hog` source has no `print(...)` calls") &&
    handoffDraft.includes("synthetic-only test invocation") &&
    checklistDraft.includes("GeoIP function v1 source-log risk — remediation and residual review") &&
    checklistDraft.includes("Confirm platform-generated pipeline execution-log retention"),
  "Privacy review must distinguish superseded GeoIP v1 source logging from active v2 and retain residual platform-log review"
);

assert.ok(
  privacyNotice.includes("generic function-completion record") &&
    handoffDraft.includes("Historical GeoIP v1 source-log finding — resolved in active v2") &&
    handoffDraft.includes("The prior source-level IP/location logging risk is resolved") &&
    handoffDraft.includes("operator must decide whether GeoIP itself is necessary") &&
    checklistDraft.includes("active function version 2") &&
    checklistDraft.includes("Confirm platform-generated pipeline execution-log retention"),
  "Privacy review must describe source-log remediation as complete while retaining GeoIP and platform-log decisions"
);

assert.ok(
  operatorHandoff.includes("inherited default event-retention period is 12 months") &&
    operatorHandoff.includes("person profiles/properties, session recordings, logs, and backups"),
  "Operator handoff must preserve the exact PostHog event-retention scope and separate data types"
);


const d1RetentionTerms = [
  "account_daily_messages",
  "SHA-256(source IP)",
  "feedback_submissions",
  "analytics_errors",
  "scheduled retention cleanup",
  "per-user D1 deletion"
];
assert.ok(
  d1RetentionTerms.every(term => operatorHandoff.includes(term) || reviewChecklist.includes(term)) &&
    privacyNotice.includes("guest digest is pseudonymous") &&
    privacyNotice.includes("no per-user deletion route for Cloudflare D1") &&
    handoffDraft.includes("The reviewed application schema does not put prompt text or raw IP in the D1 error table"),
  "Privacy review documents must disclose D1 user-linked feedback/quota records, guest IP digests, error metadata, and unresolved retention/deletion handling"
);


const inventoryDraft = readFileSync(resolve("PRIVACY_DATA_INVENTORY_DRAFT.md"), "utf8");
const cloudflareLogAndRecoveryTerms = [
  "persistent invocation logs",
  "100% head sampling",
  "maximum 7-day retention",
  "Time Travel",
  "running region \`ENAM\`",
  "jurisdiction unset"
];
assert.ok(
  cloudflareLogAndRecoveryTerms.every(term =>
    inventoryDraft.includes(term) || privacyNotice.includes(term) || operatorHandoff.includes(term) || reviewChecklist.includes(term)
  ) &&
    operatorHandoff.includes("recovery/log copies are separate from application-level row deletion") &&
    operatorHandoff.includes("the effective account plan and retention window must be checked directly"),
  "Privacy review documents must distinguish live D1 data from Time Travel recovery and record verified persistent Worker log settings"
);


const squadMemoryPrivacyTerms = [
  "### Squad memory",
  "500 characters",
  "public.squad_memories",
  "Auth user ID",
  "guest notes remain local"
];
assert.ok(
  squadMemoryPrivacyTerms.every(term => inventoryDraft.toLowerCase().includes(term.toLowerCase())) &&
    privacyNotice.includes("User-approved Squad memories") &&
    privacyNotice.includes("Saved memories are not included") &&
    operatorHandoff.includes("Production direct table grants currently give anon broad privileges including TRUNCATE") &&
    operatorHandoff.includes("RLS does not constrain TRUNCATE") &&
    reviewChecklist.includes("Critical production security finding") &&
    reviewChecklist.includes("TRUNCATE"),
  "Privacy review documents must inventory signed-in and guest Squad memories, export omissions, and the unresolved production table-privilege blocker"
);
