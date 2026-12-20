import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const worker = readFileSync("worker.js", "utf8");
const html = readFileSync("index.html", "utf8");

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
  ["verified Supabase session", worker.includes('supabaseUrl+"/auth/v1/user"')],
  ["fresh authentication requirement", worker.includes("now-authTime>300")],
  ["service-role secret guard", worker.includes("SUPABASE_SERVICE_ROLE_KEY")],
  ["D1 cleanup binding guard", worker.includes('if(!env.USAGE_DB||typeof env.USAGE_DB.batch!=="function")return json({error:"Account deletion is temporarily unavailable."},503,origin)')],
  ["per-user request limiter", worker.includes('"account-delete:"+user.id')],
  ["account deletion fails closed when its rate limiter is missing", worker.includes("const limiter=env.CHAT_LIMITER") && worker.includes("if(!limiter)return json({error:\"Account deletion protection is temporarily unavailable.\"},503,origin)")],
  ["account deletion fails closed when rate limiting throws", worker.includes("catch(e){console.error(\"Account deletion rate limit unavailable\",e);return json({error:\"Account deletion protection is temporarily unavailable.\"},503,origin);")],
  ["rate limiting occurs before any D1 cleanup", worker.indexOf('limiter.limit({key:"account-delete:"+user.id})') < worker.indexOf("env.USAGE_DB.batch(")],
  ["admin account protection", worker.includes("Transfer administrator access before deleting this account.")],
  ["D1 batch success validation", worker.includes("cleanupResults.some(result=>result?.success!==true)")],
  ["D1 cleanup precedes Auth deletion", worker.indexOf("cleanupResults.some") < worker.indexOf("/auth/v1/admin/users/")],
  ["clear account-scoped conversations", html.includes('localStorage.removeItem(STORAGE_KEY+"_"+userId)')],
  ["clear account-scoped projects", html.includes('localStorage.removeItem("combinze_projects_"+userId)')],
  ["clear account-scoped saved memory", html.includes('localStorage.removeItem("combinze_squad_memory_"+userId)')],
  ["clear account-scoped memory preference", html.includes('localStorage.removeItem("combinze_squad_memory_enabled_"+userId)')],
  ["clear guest mode flag after account deletion", html.includes('localStorage.removeItem("combinze_guest_mode")')],
  ["dedicated settings action", html.includes('row("Delete account"')],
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
for (const testName of [
  "rejects a bearer token that Supabase cannot verify",
  "rejects a future-dated authentication event before cleanup",
  "fails closed when administrator membership cannot be verified",
  "fails closed when the account-deletion rate limiter is missing or unavailable",
  "fails closed when the D1 cleanup binding is missing",
  "rejects a non-JSON request body before upstream calls or D1 writes",
  "rejects malformed JSON before upstream calls or D1 writes"
]) {
  assert.ok(workerTests.includes(testName), "Account-deletion regression test missing: " + testName);
}

console.log("Account deletion static safeguards passed (" + checks.length + " static checks + 7 regression-test presence guards).");
