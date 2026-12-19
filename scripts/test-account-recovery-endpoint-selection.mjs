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

const headersHelper = html.match(/function accountRecoveryHeaders\(extra\)\s*\{[\s\S]*?\n\}/);
assert.ok(headersHelper, "recovery requests must centralize request headers");

const createHeaders = new Function(
  "SUPABASE_KEY",
  "ACCOUNT_RECOVERY_PROXY_BASE_URL",
  headersHelper[0] + "; return accountRecoveryHeaders;",
);
const directHeaders = createHeaders("test-public-key", "")();
assert.equal(directHeaders["Content-Type"], "application/json");
assert.equal(directHeaders.apikey, "test-public-key", "direct Supabase requests need the publishable key");
const proxyHeaders = createHeaders("test-public-key", "https://recovery.example.com")({ Authorization: "Bearer sample-session" });
assert.equal(proxyHeaders["Content-Type"], "application/json");
assert.equal(proxyHeaders.Authorization, "Bearer sample-session");
assert.equal("apikey" in proxyHeaders, false, "proxy requests must let the Worker supply its configured API key");
console.log("Account recovery endpoint selection tests passed.");
