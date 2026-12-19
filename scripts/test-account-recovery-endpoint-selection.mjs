import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync("index.html", "utf8");
const config = html.match(/const ACCOUNT_RECOVERY_PROXY_BASE_URL\s*=\s*"";/);
const helper = html.match(/function accountRecoveryEndpoint\(action\)\s*\{[\s\S]*?\n\}/);
assert.ok(config, "proxy base must remain disabled until deployment is approved");
assert.ok(helper, "frontend must use the centralized recovery endpoint selector");

const createSelector = new Function(
  "SUPABASE_URL",
  "ACCOUNT_RECOVERY_PROXY_BASE_URL",
  helper[0] + "; return accountRecoveryEndpoint;",
);

const supabaseUrl = "https://project.supabase.co";
const direct = createSelector(supabaseUrl, "");
assert.equal(direct("reset"), supabaseUrl + "/functions/v1/account-recovery-reset");
assert.equal(direct("enroll"), supabaseUrl + "/functions/v1/account-recovery-enroll");

const proxy = createSelector(supabaseUrl, "https://recovery.example.com/");
assert.equal(proxy("reset"), "https://recovery.example.com/recovery/reset");
assert.equal(proxy("enroll"), "https://recovery.example.com/recovery/enroll");

assert.throws(() => proxy("other"), /Unsupported account recovery action/);
assert.throws(() => createSelector(supabaseUrl, "http://recovery.example.com")("reset"), /secure origin/);
assert.throws(() => createSelector(supabaseUrl, "https://recovery.example.com/path")("reset"), /secure origin/);
assert.throws(() => createSelector(supabaseUrl, "https://user:pass@recovery.example.com")("reset"), /secure origin/);

assert.match(html, /fetch\(accountRecoveryEndpoint\("reset"\)/, "reset must use the selector");
assert.match(html, /fetch\(accountRecoveryEndpoint\("enroll"\)/, "enrollment must use the selector");
console.log("Account recovery endpoint selection tests passed.");
