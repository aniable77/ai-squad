import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const worker = readFileSync("worker.js", "utf8");
const stagingWorker = readFileSync("staging/account-deletion-worker.js", "utf8");
const html = readFileSync("index.html", "utf8");
const operationMigration = readFileSync("migrations/0005_account_deletion_operations.sql", "utf8");
const stagingD1Schema = readFileSync("staging/account-deletion-d1-schema.sql", "utf8");

const projectSyncStart = html.indexOf("async function syncCloudProjects()");
const projectSyncEnd = html.indexOf("async function saveProject", projectSyncStart);
const projectSync = html.slice(projectSyncStart, projectSyncEnd);
const projectRemoteRead = projectSync.indexOf("const remote=await r.json()");
const projectReadScopeGuard = projectSync.indexOf("if(accountStorageId!==syncScope)return;", projectRemoteRead);
const projectPersist = projectSync.indexOf("persistProjects()", projectRemoteRead);
const projectUpload = projectSync.indexOf("const up=await fetch(", projectRemoteRead);
const projectUploadScopeGuard = projectSync.indexOf("if(accountStorageId!==syncScope)return;", projectUpload);
const librarySyncStart = html.indexOf("async function syncCloudLibrary()");
const librarySyncEnd = html.indexOf("async function deleteCloudChat", librarySyncStart);
const librarySync = html.slice(librarySyncStart, librarySyncEnd);
const libraryRemoteRead = librarySync.indexOf("const remote=await response.json()");
const libraryReadScopeGuard = librarySync.indexOf("if(accountStorageId!==syncScope)return;", libraryRemoteRead);
const libraryStorageWrite = librarySync.indexOf("localStorage.setItem(chatStorageKey(),JSON.stringify(chats))", libraryRemoteRead);
const libraryUpload = librarySync.indexOf('const up=await fetch(SUPABASE_URL+"/rest/v1/conversations?on_conflict=id"', libraryRemoteRead);
const libraryUploadScopeGuard = librarySync.indexOf("if(accountStorageId!==syncScope)return;", libraryUpload);

const checks = [
  ["dedicated account deletion route", worker.includes('url.pathname==="/account/delete"')],
  ["strict account deletion origin", worker.includes('origin!=="https://aniable77.github.io"')],
  ["requires exact production Supabase URL from Worker environment", worker.includes('new URL(typeof env.SUPABASE_URL==="string"?env.SUPABASE_URL:"")') && worker.includes('configuredUrl.origin===COMBINZE_PRODUCTION_SUPABASE_URL')],
  ["requires explicit Supabase publishable key from Worker environment", worker.includes("env.SUPABASE_PUBLISHABLE_KEY") && worker.includes("apikey:publishableKey")],
  ["pins production account deletion to the exact Combinze Supabase project", worker.includes('const COMBINZE_PRODUCTION_SUPABASE_URL="https://"+PRODUCTION_SUPABASE_PROJECT_REF+".supabase.co"') && worker.includes("supabaseUrl!==COMBINZE_PRODUCTION_SUPABASE_URL")],
  ["verified Supabase session", worker.includes('supabaseUrl+"/auth/v1/user"')],
  ["session-bound fresh authentication requirement", worker.includes("now-authTime>300") && worker.includes("claims.amr[0]") && worker.includes("claims.session_id") && worker.includes("RECENT_AUTH_METHODS.has(latestAmr.method)") && worker.includes('const RECENT_AUTH_METHODS=new Set(["password","oauth","otp","totp","sso/saml","magiclink"]);') && !worker.includes("claims.auth_time") && !worker.includes("typeof user.last_sign_in_at") && !worker.includes("Number(claims.iat)")],
  ["service-role secret guard", worker.includes("SUPABASE_SERVICE_ROLE_KEY")],
  ["production and staging Workers share the same explicit AMR allowlist", worker.match(/const RECENT_AUTH_METHODS=[^;]+;/)?.[0] === stagingWorker.match(/const RECENT_AUTH_METHODS=[^;]+;/)?.[0]],
  ["D1 cleanup binding guard", worker.includes('if(!env.USAGE_DB||typeof env.USAGE_DB.batch!=="function")return json({error:"Account deletion is temporarily unavailable."},503,origin)')],
  ["per-user request limiter", worker.includes('"account-delete:"+user.id')],
  ["account deletion fails closed when its rate limiter is missing", worker.includes("const limiter=env.CHAT_LIMITER") && worker.includes("if(!limiter)return json({error:\"Account deletion protection is temporarily unavailable.\"},503,origin)")],
  ["account deletion fails closed when rate limiting throws", worker.includes("catch(e){console.error(\"Account deletion rate limit unavailable\");return json({error:\"Account deletion protection is temporarily unavailable.\"},503,origin);")],
  ["rate limiting occurs before any D1 cleanup", worker.indexOf('limiter.limit({key:"account-delete:"+user.id})') < worker.indexOf("env.USAGE_DB.batch(")],
  ["admin account protection", worker.includes("Transfer administrator access before deleting this account.")],
  ["D1 batch success validation", worker.includes("cleanupResults.some(result=>result?.success!==true)")],
  ["D1 cleanup precedes Auth deletion", worker.indexOf("cleanupResults.some") < worker.indexOf("/auth/v1/admin/users/")],
  ["durable hashed account lock", worker.includes("accountDeletionUserKey(user.id)") && worker.includes("combinze-account-deletion:") && worker.includes("ON CONFLICT(user_key) DO NOTHING RETURNING operation_id")],
  ["duplicate request returns the existing operation reference", worker.includes("existing?.operation_id||null")],
  ["atomic D1 cleanup and Auth-pending state transition", worker.includes("UPDATE account_deletion_operations SET status='auth_delete_pending'") && worker.includes("cleanupResults[2]?.meta?.changes!==1")],
  ["retain lock for uncertain Auth outcomes", worker.includes("status='needs_reconciliation'") && worker.includes("Account deletion outcome could not be confirmed")],
  ["record completed operation after Auth deletion", worker.includes("SET status='complete'")],
  ["return non-secret operation reference for support", worker.includes("reference:operationId") && html.includes('(result.reference?" Reference: "+result.reference:"")')],
  ["report successful deletion when operation bookkeeping needs reconciliation", worker.includes("reconciliationRequired:true") && html.includes("result.reconciliationRequired") && html.includes("operation record needs reconciliation")],
  ["D1 operation table migration defines unique account lock", /user_key TEXT PRIMARY KEY NOT NULL/.test(operationMigration) && /operation_id TEXT NOT NULL UNIQUE/.test(operationMigration)],
  ["staging D1 schema includes operation ledger and rate-limit tables", /CREATE TABLE IF NOT EXISTS account_deletion_operations/.test(stagingD1Schema) && /CREATE TABLE IF NOT EXISTS account_deletion_rate_limits/.test(stagingD1Schema)],
  ["staging D1 schema is explicitly isolated from production", stagingD1Schema.includes("STAGING ONLY") && stagingD1Schema.includes("Never apply this file to the production")],
  ["D1 operation state is constrained", /status IN \('started', 'auth_delete_pending', 'needs_reconciliation', 'complete'\)/.test(operationMigration)],
  ["D1 operation table stores only the hashed user key", /SHA-256 digest of a purpose-prefixed verified Supabase user ID/.test(operationMigration) && !/user_id TEXT/i.test(operationMigration)],
  ["clear account-scoped conversations", html.includes('localStorage.removeItem(STORAGE_KEY+"_"+userId)')],
  ["clear account-scoped projects", html.includes('localStorage.removeItem("combinze_projects_"+userId)')],
  ["clear account-scoped saved memory", html.includes('localStorage.removeItem("combinze_squad_memory_"+userId)')],
  ["clear account-scoped memory preference", html.includes('localStorage.removeItem("combinze_squad_memory_enabled_"+userId)')],
  ["clear the local Supabase session after confirmed deletion", html.includes('authClient.auth.signOut({scope:"local"})')],
  ["clear guest mode flag after account deletion", html.includes('localStorage.removeItem("combinze_guest_mode")')],
  ["dedicated settings action", html.includes('row("Delete account"')],
  ["verify confirmed deletion response before browser cleanup", html.includes("if(result.success!==true||result.deleted!==true)")],
  ["hide account deletion outside the matching signed-in account and prevent duplicate rows", html.includes('featureTitle.textContent!=="Settings"') && html.includes('some(item=>item.firstElementChild?.textContent==="Delete account")')],
  ["explicit destructive confirmation", html.includes("DELETE MY ACCOUNT")],
  ["correct account deletion route", html.includes('replace(/'+String.fromCharCode(92)+'/chat$/,"/account/delete")')],
  ["clear account-scoped saved prompts", html.includes('localStorage.removeItem("combinze_saved_prompts_"+userId)')],
  ["clear account-scoped memory migration marker", html.includes('localStorage.removeItem("combinze_squad_memory_migrated_"+userId)')],
  ["Projects sync rechecks the account before persisting remote data", projectRemoteRead >= 0 && projectReadScopeGuard > projectRemoteRead && projectReadScopeGuard < projectPersist && projectPersist > projectRemoteRead],
  ["Projects sync rechecks the account after cloud writes", projectUpload >= 0 && projectUploadScopeGuard > projectUpload],
  ["Library sync rechecks the account before persisting remote data", libraryRemoteRead >= 0 && libraryReadScopeGuard > libraryRemoteRead && libraryReadScopeGuard < libraryStorageWrite && libraryStorageWrite > libraryRemoteRead],
  ["Library sync rechecks the account after cloud writes", libraryUpload >= 0 && librarySync.indexOf("if(accountStorageId!==syncScope)return;", libraryUpload) > libraryUpload],
  ["invalidate in-flight account-scoped sync", html.includes('accountStorageId="deleted:"+userId')],
  ["remove deleted identity from remembered sign-in list", html.includes('const rememberedAccountKey="combinze_recent_accounts_v2"') && html.includes("deletedIdentifiers")]
];

for (const [name, passed] of checks) {
  assert.equal(passed, true, "Account-deletion guard missing: " + name);
}
const workerTests = readFileSync("scripts/account-deletion-worker.test.mjs", "utf8");
const requiredWorkerTests = [
  "fails closed when the production Supabase URL or publishable key is missing",
  "rejects a non-production Supabase project before any Auth or D1 request",
  "rejects a bearer token that Supabase cannot verify",
  "rejects a future-dated authentication event before cleanup",
  "uses session-scoped AMR timestamp when Supabase JWT omits auth_time",
  "rejects a stale session AMR even when another sign-in made last_sign_in_at recent",
  "does not treat token_refresh or a recent JWT iat as fresh authentication",
  "accepts only explicitly approved interactive AMR methods",
  "accepts a recent session-scoped OAuth AMR timestamp when auth_time is omitted",
  "rejects string-typed latest AMR timestamps even when auth_time is present",
  "rejects a recent auth_time when the newest AMR method is recovery",
  "rejects a recent auth_time when the newest AMR method is token_refresh",
  "rejects an auth_time-only token without a recognized AMR method",
  "rejects recovery, signup, invitation, unknown, and maintenance AMR methods",
  "requires the verified user's matching session_id claim",
  "rejects a session token whose sub differs from the Supabase-verified user",
  "fails closed when administrator membership cannot be verified",
  "fails closed when the account-deletion rate limiter is missing or unavailable",
  "fails closed when the D1 cleanup binding is missing",
  "rejects a non-JSON request body before upstream calls or D1 writes",
  "rejects malformed JSON before upstream calls or D1 writes",
  "fails closed when the durable operation table migration is absent",
  "blocks a duplicate deletion while an earlier operation owns the account lock",
  "serializes concurrent deletion requests to one cleanup and Auth DELETE",
  "does not treat an asynchronous Auth 202 response as confirmed deletion",
  "retains the operation reference when D1 committed but the batch response was lost",
  "returns an operation reference when a failed D1 batch leaves its lock unreleased",
  "returns an operation reference when lock release reports zero changed rows",
  "records an uncertain Auth timeout for operator reconciliation",
  "retains a durable completion record when Auth reports an already-absent user",
  "reports reconciliation when Auth deletes the user but D1 completion bookkeeping fails",
  "holds the account lock for operator reconciliation if Auth deletion fails after D1 cleanup",
  "does not delete the Auth user when D1 reports an unsuccessful batch result"
];
for (const testName of requiredWorkerTests) {
  assert.ok(workerTests.includes(testName), "Account-deletion regression test missing: " + testName);
}

const stagingWorkerTests = readFileSync("scripts/account-deletion-staging-worker.test.mjs", "utf8");
for (const testName of [
  "accepts a recent session-scoped OAuth AMR timestamp when auth_time is omitted",
  "rejects a fresh-looking AMR timestamp when the signed JWT has no session_id",
  "rejects a session-bound timestamp when the JWT subject differs from the verified user",
  "rejects recovery, signup, invitation, unknown, and maintenance AMR methods",
  "accepts the documented SAML AMR method",
  "stops before cleanup when Supabase rejects the bearer session",
  "rejects string-typed latest AMR timestamps even when auth_time is present",
  "rejects a recent auth_time when the newest AMR method is recovery",
  "rejects a recent auth_time when the newest AMR method is token_refresh",
  "rejects an auth_time-only token without a recognized AMR method"
]) {
  assert.ok(stagingWorkerTests.includes(testName), "Staging account-deletion regression test missing: " + testName);
}

console.log("Account deletion static safeguards passed (" + checks.length + " checks + " + requiredWorkerTests.length + " production + 10 staging regression-test presence guards).");
