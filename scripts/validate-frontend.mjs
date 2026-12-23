import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";

const html = readFileSync("index.html", "utf8");
const adminHtml = readFileSync("admin.html", "utf8");
const statusHtml = readFileSync("status.html", "utf8");
const supportHtml = readFileSync("support.html", "utf8");
const robots = readFileSync("robots.txt", "utf8");
const sitemap = readFileSync("sitemap.xml", "utf8");
const manifest = JSON.parse(readFileSync("manifest.webmanifest", "utf8"));
const sw = readFileSync("sw.js", "utf8");
const worker = readFileSync("worker.js", "utf8");
const signupFunction = readFileSync("supabase/functions/username-signup/index.ts", "utf8");
const signupRateLimitMigration = readFileSync("migrations/0004_atomic_username_signup_rate_limit.sql", "utf8");
const staging = readFileSync("scripts/stage-pages.mjs", "utf8");

const posthogGuardStart = html.indexOf("if (!token");
const posthogGuardReturn = html.indexOf("return;", posthogGuardStart);
const posthogGuard = posthogGuardStart >= 0 && posthogGuardReturn >= 0
  ? html.slice(posthogGuardStart, posthogGuardReturn + "return;".length)
  : "";
if (!html.includes('const token = "__COMBINZE_POSTHOG_TOKEN__";') ||
    !html.includes('const apiHost = "__COMBINZE_POSTHOG_API_HOST__";') ||
    !posthogGuard.includes('token.startsWith("__")') ||
    !posthogGuard.includes('token.includes("PLACEHOLDER")') ||
    !posthogGuard.includes("!apiHost") ||
    !posthogGuard.includes('apiHost.startsWith("__")') ||
    !posthogGuard.includes("test(apiHost)")) {
  throw new Error("PostHog must remain disabled when its token or regional ingestion host is missing or invalid");
}

const phoneIntroRules = [
  "min-height:44px!important",
  "padding:8px 12px!important",
  "width:40px!important;height:40px!important;min-width:40px!important",
  ".main .agent-options label",
  "position:fixed!important;inset:0!important",
  "width:100vw!important;max-width:100vw!important",
  "left:0!important;right:0!important;transform:none!important",
  ".main{",
  "grid-column:1!important;position:relative!important",
  "overscroll-behavior-x:none!important",
  "overflow-x:hidden!important",
  ".main:has(#messages) .turn-body",
  ".main:has(#messages) .turn-text",
  ".main:has(#messages) .turn-action-row",
  "flex-wrap:wrap!important;min-width:0!important",
  ".main:has(#messages) .messages",
  ".main:has(#messages){\n  height:100dvh!important",
  ".main:has(#messages) .messages{\n  display:block;flex:1 1 0!important;height:auto!important",
  "background:transparent!important;color:#f4f4f5!important",
  "overflow-y:auto!important;overflow-x:hidden!important",

  ".main:has(#messages) .turn.user-turn .turn-text",
  "background:#1717a8",
  ".main:has(#messages) .composer-wrap",
  "position:relative;z-index:6;flex:none",

  ".intro-copy{grid-row:1",
  ".intro-stage{grid-row:2",
  "contain:layout paint",
  ".intro-orbit-track{width:min(calc(100vw - 104px),270px)",
  ".intro-stage{grid-row:2;position:relative",
  ".main:has(.messages .welcome) .squad-wallpaper .wallpaper-core{\n  left:50vw;top:12%;transform:translate(-50%,-50%);width:104px",
  ".main:has(.messages .welcome) .welcome h1{text-shadow:0 2px 18px"
];
for (const rule of phoneIntroRules) {
  if (typeof rule !== "string" || !rule.trim()) throw new Error("Phone intro validation contains an empty rule");
  if (!html.includes(rule)) throw new Error("Phone intro layout is missing required rule: " + rule);
}
if (!/<meta[^>]+name=["']viewport["']/i.test(html)) throw new Error("Missing mobile viewport");
if (!/id="attachmentInput"[^>]*aria-label="Attach files to your message"/.test(html)) throw new Error("Attachment input must expose an accessible label");
if (!/serviceWorker\.register/.test(html)) throw new Error("Service worker registration is missing");
if (!/id="exportAllData"/.test(html) || !/addEventListener\("click",exportAllData\)/.test(html) || !/function exportAllData\(\)/.test(html)) throw new Error("All-data export control must be wired to its export handler");
if (!/function persistProjects\(\)\{[\s\S]*?\}updateChatActions\(\)/.test(html)) throw new Error("Project changes must refresh all-data export availability");
if (!/Choose a Combinze backup JSON file/.test(html) || !/data\.schemaVersion===1/.test(html) || !/data\.product==="Combinze"/.test(html) || !/Backup files must be 5 MB or smaller/.test(html) || !/Existing data will be kept/.test(html)) throw new Error("Data controls must validate and safely merge supported Combinze backups");
if (!/row\("Saved prompts","Keep reusable instructions ready for chat",\{label:"Open",run:\(\)=>openFeature\("prompts"\)\}\)/.test(html) || !/combinze_saved_prompts_/.test(html) || !/You can save up to 30 prompts/.test(html) || !/composer\.value=item\.text/.test(html) || !/composer\.focus\(\)/.test(html)) throw new Error("Saved prompts must be account-scoped, capped, and inserted without auto-sending");

if (!/m\.feedback==="helpful"\?"✓ Helpful":"👍 Helpful"/.test(html) || !/m\.feedback==="not_helpful"\?"✓ Not helpful":"👎 Not helpful"/.test(html) || !/aria-pressed/.test(html) || !/function setFeedback\(value\)/.test(html)) throw new Error("Assistant answers must expose toggleable, accessible helpfulness feedback");

if (!/id="authEmail"[^>]*aria-label="Username or email"/.test(html) ||
    !/id="authPassword"[^>]*aria-label="Password"/.test(html) ||
    !/id="imagePrompt"[^>]*aria-label="Image description"/.test(html)) {
  throw new Error("Sign-in and image prompt fields must expose accessible labels");
}

const declaredIds = new Set([...html.matchAll(/\bid=["']([^"']+)["']/g)].map(match => match[1]));
const referencedIds = [...html.matchAll(/getElementById\(["']([^"']+)["']\)/g)].map(match => match[1]);
const missingIds = [...new Set(referencedIds.filter(id => !declaredIds.has(id)))];
if (missingIds.length) throw new Error(`Application references missing DOM id(s): ${missingIds.join(", ")}`);

const adminDeclaredIds = new Set([...adminHtml.matchAll(/\bid=["']([^"']+)["']/g)].map(match => match[1]));
const adminReferencedIds = [...adminHtml.matchAll(/getElementById\(["']([^"']+)["']\)/g)].map(match => match[1]);
const missingAdminIds = [...new Set(adminReferencedIds.filter(id => !adminDeclaredIds.has(id)))];
if (missingAdminIds.length) throw new Error(`Admin dashboard references missing DOM id(s): ${missingAdminIds.join(", ")}`);
if (!adminHtml.includes('id="feedbackInbox"') ||
    !adminHtml.includes('id="feedbackRows"') ||
    !adminHtml.includes('id="refreshFeedback"') ||
    !adminHtml.includes('fetch(ROUTER+"/admin/feedback"') ||
    !adminHtml.includes('Authorization:"Bearer "+currentSession.access_token') ||
    !adminHtml.includes('message.textContent=String(item.message||"")') ||
    !adminHtml.includes('refreshFeedback").addEventListener("click",loadFeedback)') ||
    !adminHtml.includes('loadProductAnalytics(),loadFeedback()')) {
  throw new Error("Admin feedback inbox must use the protected endpoint and render submitted messages as text");
}

for (const [label, source] of [["status page", statusHtml], ["support page", supportHtml]]) {
  const declared = new Set([...source.matchAll(/\bid=["']([^"']+)["']/g)].map(match => match[1]));
  const referenced = [...source.matchAll(/getElementById\(["']([^"']+)["']\)/g)].map(match => match[1]);
  const missing = [...new Set(referenced.filter(id => !declared.has(id)))];
  if (missing.length) throw new Error(`${label} references missing DOM id(s): ${missing.join(", ")}`);
}


if (/id="makerModeBtn"|getElementById\("makerModeBtn"\)\.addEventListener/.test(html)) throw new Error("Paid Maker Pro toggle and its click handler must not ship in the free workspace");

if (!/id="workspaceAdSlot"[^>]*data-ad-slot="workspace-inline"[^>]*hidden/.test(html)) throw new Error("Workspace ad slot must exist but remain hidden until provider approval");
if (!/const AD_CONFIG=Object\.freeze\(\{enabled:false,provider:"",publisherId:"",slots:Object\.freeze\(\{workspace:""\}\)\}\)/.test(html)) throw new Error("Ads must remain disabled until a provider and adult-managed publisher account are configured");
if (/googlesyndication|pagead2\.googlesyndication|adsbygoogle/i.test(html)) throw new Error("Unapproved ad network code must not be shipped");

function validateInlineScripts(source, label, allowEmpty = false) {
  const scripts = [...source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
    .filter(([, attrs, body]) => !/\bsrc\s*=/.test(attrs) && !/\btype=["']application\/ld\+json["']/i.test(attrs) && body.trim());
  if (!scripts.length) {
    if (allowEmpty) return 0;
    throw new Error(`No inline scripts found in ${label}`);
  }

  scripts.forEach(([, attrs, body], index) => {
    const isModule = /\btype=["']module["']/i.test(attrs);
    const file = `/tmp/combinze-${label.replace(/[^a-z0-9]+/gi, "-")}-inline-${index}.${isModule ? "mjs" : "js"}`;
    writeFileSync(file, body);
    const check = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
    if (check.status !== 0) {
      process.stderr.write(check.stderr || check.stdout);
      throw new Error(`JavaScript syntax check failed in ${label}, inline script ${index + 1}`);
    }
  });
  return scripts.length;
}

if (!html.includes('textContent="Run preview"') || !html.includes('frame.setAttribute("sandbox","allow-scripts")')) throw new Error("Chat code blocks must include a sandboxed HTML preview");
const appScriptCount = validateInlineScripts(html, "workspace");
const adminScriptCount = validateInlineScripts(adminHtml, "admin dashboard");
const statusScriptCount = validateInlineScripts(statusHtml, "status page");
const supportScriptCount = validateInlineScripts(supportHtml, "support page", true);

const cacheAssets = sw.match(/const CORE=\[([\s\S]*?)\]/)?.[1] || "";
const assets = [...cacheAssets.matchAll(/["'](\.\/[^"']+)["']/g)].map(match => match[1]);
for (const asset of assets) {
  const path = asset.replace(/^\.\//, "");
  if (!existsSync(path)) throw new Error(`Service worker precache asset is missing: ${path}`);
}
for (const icon of manifest.icons || []) {
  const path = icon.src.replace(/^\.\//, "");
  if (!existsSync(path)) throw new Error(`Manifest icon is missing: ${path}`);
}

const stagingCheck = spawnSync(process.execPath, ["--check", "scripts/stage-pages.mjs"], { encoding: "utf8" });
if (stagingCheck.status !== 0) {
  process.stderr.write(stagingCheck.stderr || stagingCheck.stdout);
  throw new Error("Pages staging script syntax check failed");
}
if (staging.includes("studio.html")) throw new Error("Pages staging must not publish a standalone Code Studio page");
if (!staging.includes("const PUBLIC_FILES = [") || !staging.includes("copyFileSync(source, destination)")) {
  throw new Error("Pages deployment must use an explicit public-file allowlist");
}
for (const publicDiscoveryFile of ["robots.txt", "sitemap.xml"]) { if (!staging.includes(`"${publicDiscoveryFile}"`)) throw new Error(`Pages staging must publish ${publicDiscoveryFile}`); }
for (const privateOrSourceFile of ["worker.js", "migrations/", "scripts/"]) {
  if (staging.includes(`"${privateOrSourceFile}"`)) {
    throw new Error(`Pages staging allowlist must not publish ${privateOrSourceFile}`);
  }
}


if (!signupFunction.includes("Content-Type must be application/json") ||
    !signupFunction.includes("Request body must be valid JSON") ||
    !signupFunction.includes("Request body must be a JSON object")) {
  throw new Error("Username signup must reject malformed or non-JSON request payloads");
}
if (!/if \(!\/\^application\\\/json\(\?:\\s\*;\|\$\)\/i\.test\(contentType\)\)/.test(signupFunction)) {
  throw new Error("Username signup Content-Type validation must use a valid JSON media-type regex");
}
if (!/admin\.rpc\(["']reserve_username_signup_attempt["']/.test(signupFunction) ||
    /username_signup_attempts["']\)\s*\.select\(/.test(signupFunction)) {
  throw new Error("Username signup must use the atomic database rate-limit reservation");
}
if (!/pg_advisory_xact_lock/.test(signupRateLimitMigration) ||
    !/grant execute on function public\.reserve_username_signup_attempt\(text\) to service_role/i.test(signupRateLimitMigration) ||
    /grant execute on function public\.reserve_username_signup_attempt\(text\) to (public|anon|authenticated)/i.test(signupRateLimitMigration)) {
  throw new Error("Username signup rate-limit RPC must serialize reservations and remain service-role-only");
}

const specialistRequirements = [
  ["Thinker", "identify assumptions"],
  ["Creator", "Avoid generic filler"],
  ["Researcher", "Never pretend to browse"],
  ["Builder", "secure, maintainable defaults"]
];
for (const [specialist, requirement] of specialistRequirements) {
  const start = worker.indexOf(specialist.toLowerCase() + ":{name:\"" + specialist + "\"");
  const end = start < 0 ? -1 : worker.indexOf("},", start);
  const prompt = start < 0 ? "" : worker.slice(start, end < 0 ? start + 1600 : end);
  if (!prompt.includes(requirement)) throw new Error(specialist + " backend instructions are missing their specialist-specific quality requirements");
}
if (!worker.includes("Do not expose private chain-of-thought") ||
    !worker.includes("Do not invent citations") ||
    !worker.includes("Do not claim to have executed, deployed, or verified")) {
  throw new Error("Specialist instructions must enforce transparent, safe response boundaries");
}

if (!worker.includes("Only explain Combinze or describe the specialist team when the user directly asks") ||
    !worker.includes("Do not volunteer product introductions, team biographies, capability lists") ||
    !worker.includes("The latest user message is the only request to answer") ||
    !worker.includes("do not list the four specialists or repeat a previous introduction") ||
    !worker.includes("If the latest user message is only a simple greeting") ||
    !worker.includes("one short greeting sentence of 3–10 words, and never exceed 10 words") ||
    !worker.includes("Do not add a capability list, product description, follow-up sales pitch")) {
  throw new Error("Specialist prompts must answer the latest request without repeating unsolicited team introductions");
}


if (worker.includes("@cf/qwen/qwq-32b") ||
    !worker.includes("@cf/qwen/qwen3.8-27b") ||
    !worker.includes('reasoning_effort:"medium"')) {
  throw new Error("Think Harder must use the supported Qwen 3.8 reasoning model and enable reasoning");
}
if (!/const inputRate=body\.thinking===true\?0\.45:0\.10;const outputRate=body\.thinking===true\?3\.20:0\.30;/.test(worker)) {
  throw new Error("AI budget estimates must match the selected model's published token rates");
}

const workerCheck = spawnSync(process.execPath, ["--check", "worker.js"], { encoding: "utf8" });
if (workerCheck.status !== 0) {
  process.stderr.write(workerCheck.stderr || workerCheck.stdout);
  throw new Error("Worker JavaScript syntax check failed");
}

const originGuard = worker.indexOf('if(origin&&!ALLOWED.has(origin))');
const bodyReader = worker.indexOf('request.body?.getReader()');

if (!worker.includes('env.RUNTIME_ENV==="staging"') ||
    !worker.includes('env.SUPABASE_URL') ||
    !worker.includes('env.SUPABASE_PUBLISHABLE_KEY') ||
    !worker.includes('env.ALLOWED_ORIGINS') ||
    !worker.includes('Staging Supabase and origin configuration is required.') ||
    !worker.includes('supabaseUrl+"/auth/v1/user"') ||
    !worker.includes('supabaseUrl+"/rest/v1/app_control')) {
  throw new Error("Staging Worker must require explicit isolated Supabase and origin bindings and route auth/control calls through them");
}
if ((worker.split("https://xijmhboevhtjqlirdsoc.supabase.co").length - 1) !== 1 ||
    (worker.split("sb_publishable_gIJWfjFpcTjwjDSmKiy3-Q_zqsMbJA-").length - 1) !== 1) {
  throw new Error("Production Supabase configuration may appear only once as the explicit production fallback");
}
if (originGuard < 0 || bodyReader < 0 || originGuard > bodyReader) {
  throw new Error("Worker must reject disallowed origins before reading POST bodies");
}

const budgetReservation = worker.indexOf('reserveUsage(env,"chat",reserve,usageDay)');
const dailyReservation = worker.indexOf('reserveDailyMessage(env,key,dailyMessageId,usageDay)');
if (budgetReservation < 0 || dailyReservation < 0 || budgetReservation > dailyReservation) {
  throw new Error("Worker must reserve AI budget before consuming a daily message allowance");
}
const quotaFailure = worker.indexOf('if(!dailyUsage.allowed)');
const refund = worker.indexOf('adjustUsage(env,-reserve,usageDay)', quotaFailure);
if (quotaFailure < 0 || refund < quotaFailure) {
  throw new Error("Worker must refund the AI budget reservation when daily quota rejects a request");
}


for (const rule of [
  ".main:has(.messages .welcome) .squad-wallpaper{display:none!important}",
  ".agent-options{display:grid!important;",
  ".welcome h1{max-width:360px;font-size:clamp(27px,7.2vw,34px)!important"
]) {
  if (!html.includes(rule)) throw new Error(`Phone-first workspace regression rule missing: ${rule}`);
}

for (const rule of [
  "/* Authoritative phone layout: also catches iPhones requesting desktop-site viewport sizing. */",
  "@media (max-width:760px), (pointer:coarse) and (max-device-width:760px)",
  ".app{",
  "grid-template-columns:minmax(0,1fr)!important",
  ".mobile-menu{display:grid!important}",
  ".intro-hero{display:grid!important;grid-template-columns:minmax(0,1fr)!important;grid-template-rows:auto auto!important",
  ".intro-stage{grid-row:2!important",
  ".main:has(#messages) .turn.user-turn .turn-text{",
  "text-align:right!important;line-height:1.65!important"
]) {
  if (!html.includes(rule)) throw new Error(`Authoritative responsive layout rule missing: ${rule}`);
}
if (!html.includes("--combinze-visual-height") ||
    !html.includes(".main:has(#messages) .composer-wrap{position:absolute!important") ||
    html.includes(".main:has(.messages .turn)") ||
    !html.includes("window.visualViewport.addEventListener(\"resize\",update") ||
    !html.includes("window.visualViewport.addEventListener(\"scroll\",update") ||
    !html.includes(".main:has(#messages) .composer-wrap{position:absolute!important") ||
    !html.includes("padding-bottom:calc(var(--combinze-composer-height, 360px) + 16px)!important") || !html.includes("new ResizeObserver")) {
  throw new Error("Mobile chat must follow the visual viewport and keep its composer docked at the bottom");
}
if (!sw.includes('const CACHE="combinze-shell-v31"')) {
  throw new Error("Service worker shell cache must be refreshed for the responsive layout release");
}


for (const rule of [
  ".main:has(.messages .welcome) .welcome h1{",
  "max-width:300px!important",
  ".main:has(.messages .welcome) .suggestions{display:none!important}",
  ".main:has(.messages .welcome) .squad-wallpaper{",
  "left:50vw;top:12%;width:210px;transform:translateX(-50%);",
  "left:50vw;top:12%;transform:translate(-50%,-50%);width:104px;gap:5px",
  ".main:has(.messages .welcome) .wallpaper-agent{",
  "left:50vw;top:12%;width:40px;height:40px;margin:-20px",
  "display:block!important;opacity:.48!important;"
]) {
  if (!html.includes(rule)) throw new Error(`Mobile welcome layout rule missing: ${rule}`);
}

if (!html.includes(".main:has(#messages) .agent-options label,.main:has(#messages) .agent-all") || !html.includes("min-height:30px!important;height:30px!important")) {
  throw new Error("Phone specialist picker must use compact 30px controls");
}
console.log(`Validated ${appScriptCount} workspace, ${adminScriptCount} admin, ${statusScriptCount} status, and ${supportScriptCount} support inline script(s), public-page DOM references, Pages staging allowlist, Worker syntax and request safeguards, manifest JSON, mobile viewport, and ${assets.length} precache asset(s).`);

const daySnapshot = worker.match(/const usageDay=utcDay\(\);const reserve=/g) || [];
if (daySnapshot.length !== 2) throw new Error("Chat and image requests must snapshot the UTC usage day before reserving budget");
if (!/function reserveUsage\(env,kind,amount,day=utcDay\(\)\)/.test(worker) ||
    !/function adjustUsage\(env,delta,day=utcDay\(\)\)/.test(worker)) {
  throw new Error("Usage reservations and adjustments must accept an explicit UTC accounting day");
}
if (/adjustUsage\(env,(?:-reserve|actual-reserve)\)/.test(worker)) {
  throw new Error("Every usage adjustment must use the request's original accounting day");
}

if (!/function reserveDailyMessage\(env,key,requestId,day=utcDay\(\)\)/.test(worker) ||
    !/reserveDailyMessage\(env,key,dailyMessageId,usageDay\)/.test(worker)) {
  throw new Error("Daily message quota must use the same request-start UTC day as AI budget accounting");
}


if (!/const syncScope=accountStorageId/.test(html) ||
    !/accountStorageId!==syncScope\|\|user\.id!==syncScope/.test(html) ||
    !/if\(accountStorageId!==syncScope\)return/.test(html) ||
    !/let projectSyncBusy=false,projectSyncAgain=false/.test(html) ||
    !/if\(projectSyncAgain\)\{projectSyncAgain=false;syncCloudProjects\(\)\}/.test(html)) {
  throw new Error("Cloud chat and project sync must isolate in-flight work across account switches");
}

// Keep the async admin gate tied to the identity that initiated the check.
if (!html.includes("async function refreshAdminAccess(){") ||
    !html.includes("userId!==syncScope") ||
    !html.includes("const isAdmin=await r.json()") ||
    !html.includes("currentData.session?.user?.id!==syncScope")) {
  throw new Error("Admin visibility checks must remain scoped to the authenticated account across async responses");
}

if (!/async function deleteCloudChat\(chatId,syncScope\)/.test(html) ||
    !/userData\.user\?\.id!==syncScope/.test(html) ||
    !/async function deleteChat\(chatId\)[\s\S]*?const syncScope=accountStorageId;const removed=await deleteCloudChat\(chatId,syncScope\);if\(accountStorageId!==syncScope\)return/.test(html)) {
  throw new Error("Chat deletion must verify the authenticated account and ignore stale results after account switches");
}

if (!/async function clearAllSquadMemory\(\)/.test(html) ||
    !html.includes('"/rest/v1/squad_memories?user_id=eq."+encodeURIComponent(scope)') ||
    !/method:"DELETE",headers:cloudHeaders\(session\.access_token\)/.test(html) ||
    !html.includes("if(!response.ok)throw new Error(\"Cloud memory could not be cleared") ||
    !html.includes("if(accountStorageId!==scope||squadMemoryClearLock||squadMemoryMutationLock||revision!==squadMemoryRevision)return")) {
  throw new Error("Signed-in Squad memory clearing must delete the user's cloud rows and ignore stale sync responses");
}
if (!html.includes("await clearAllSquadMemory()") ||
    !html.includes("finally{clearMemory.disabled=false;clearMemory.textContent=\"Clear saved squad memory\"}")) {
  throw new Error("Memory deletion UI must await cleanup and provide an honest success/failure state");
}

if (!/async function updateCloudSquadMemory\(id,content,scope=accountStorageId\)/.test(html) ||
    !/async function deleteCloudSquadMemory\(id,scope=accountStorageId\)/.test(html) ||
    !html.includes('if(error||!session?.access_token||session.user?.id!==scope||accountStorageId!==scope||squadMemoryClearLock||revision!==squadMemoryRevision)throw new Error("Your sign-in session changed or memory cleanup started.') ||
    !html.includes('method:"PATCH"') ||
    !html.includes('method:"DELETE"') ||
    !html.includes('user_id=eq."+encodeURIComponent(scope)') ||
    !html.includes('status.textContent="Memory deleted."')) {
  throw new Error("Individual synced memory updates and deletions must verify the active owner and fail closed");
}




const literalIds = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map(match => match[1]);
const duplicateLiteralIds = [...new Set(literalIds.filter((id, index) => literalIds.indexOf(id) !== index))];
if (duplicateLiteralIds.length) throw new Error("Workspace HTML contains duplicate IDs: " + duplicateLiteralIds.join(", "));
if (!/row\("Replay quick tour","Take the four-step introduction again",\{label:"Start",run:\(\)=>\{localStorage\.removeItem\(onboardingKey\);onboardingIndex=0;renderOnboarding\(\);featureModal\.hidden=true;onboardingOverlay\.hidden=false;onboardingOverlay\.dataset\.open="1";/.test(html)) throw new Error("Account settings must provide a working way to replay onboarding");

if (!html.includes('cloud.id="libraryCloudSyncStatus"') ||
    !html.includes('["cloudSyncStatus","libraryCloudSyncStatus"]')) {
  throw new Error("Header and Library cloud-sync indicators must have unique IDs and update together");
}

if (!/const CACHE="combinze-shell-v31"/.test(sw) ||
    !/const isCacheableAsset=request=>/.test(sw) ||
    !/request\.destination==="script"/.test(sw) ||
    !/request\.destination==="style"/.test(sw) ||
    !/request\.destination==="image"/.test(sw) ||
    !/request\.destination==="font"/.test(sw) ||
    !/if\(!isCacheableAsset\(request\)\)return/.test(sw)) {
  throw new Error("Service worker must cache only explicitly supported static asset destinations");
}
if (!/request\.headers\.has\("Authorization"\)/.test(sw) ||
    !/function isSafePublicResponse|const isSafePublicResponse=/.test(sw) ||
    !sw.includes(String.raw`return !/\b(no-store|private)\b/i`) ||
    !/if\(isSafePublicResponse\(response\)\)/.test(sw) ||
    !/response\.headers\.has\("Set-Cookie"\)/.test(sw)) {
  throw new Error("Service worker must not cache authorized, private, no-store, or cookie-setting responses");
}

const cacheControlGuard = /\b(no-store|private)\b/i;
if (cacheControlGuard.test("private") === false ||
    cacheControlGuard.test("no-store") === false ||
    cacheControlGuard.test("public, max-age=3600") === true) {
  throw new Error("Cache-Control guard must reject private/no-store directives and allow public cache directives");
}

for (const unavailableView of [
  'data-view="scheduled"',
  'data-view="plugins"',
  'data-view="remote"',
  'data-view="health"',
  'data-view="finances"',
  'data-view="billing"'
]) {
  if (html.includes(unavailableView)) throw new Error("Unavailable beta feature must stay out of navigation: " + unavailableView);
}

if (html.includes('view==="billing"') || html.includes('Plans & billing') || html.includes("planCard(")) {
  throw new Error("Dormant billing and paid-plan preview code must stay out of the free beta UI");
}
if (html.includes('id="submissionBoostOpen"') ||
    html.includes('id="submissionBoostModal"') ||
    html.includes('row("Notifications"') ||
    html.includes('row("Voice"')) {
  throw new Error("Unconnected paid/notification/voice previews must not appear in the public beta UI");
}

if (html.includes("Camera, Photos, Files and Plugins are next") ||
    html.includes("class=\"tools-coming\"")) {
  throw new Error("The Tools menu must not advertise unconnected coming-soon integrations");
}

if (html.includes("Maker Pro")) {
  throw new Error("The free beta must not display paid-plan Maker Pro branding");
}



if (/id="supportForm"|id="customAmount"|data-amount=|Preview contribution/i.test(supportHtml) ||
    !/Optional support contributions are planned/.test(supportHtml) ||
    !/payment processing is not connected yet/.test(supportHtml) ||
    !/Report a bug or suggest an idea/.test(supportHtml)) {
  throw new Error("Support page must describe planned contributions honestly and keep nonfunctional payment controls out of the beta");
}

if (!/id="betaAccessNotice"/.test(html) ||
    html.includes("password recovery is being built") ||
    /id="accountRecoveryNotice"/.test(html) ||
    !html.includes("New username/password account creation is paused during this beta") ||
    !html.includes("Existing username/password accounts can still log in") ||
    !html.includes("continue with Google") ||
    !html.includes("try Combinze as a guest")) {
  throw new Error("Sign-in must disclose the beta enrollment policy and preserve existing login options");
}

const signupGuardIndex = signupFunction.indexOf("if (!USERNAME_SIGNUPS_ENABLED)");
const signupBodyReadIndex = signupFunction.indexOf("await req.text()");
const signupAdminClientIndex = signupFunction.indexOf("createClient(url, serviceKey");
if (!signupFunction.includes("const USERNAME_SIGNUPS_ENABLED = false;") ||
    signupGuardIndex < 0 ||
    signupBodyReadIndex < 0 ||
    signupAdminClientIndex < 0 ||
    signupGuardIndex > signupBodyReadIndex ||
    signupGuardIndex > signupAdminClientIndex ||
    html.includes("/functions/v1/username-signup") ||
    /Choose a username|Create account/.test(html)) {
  throw new Error("Username/password signup must fail closed in both the UI and Edge Function during the beta");
}
if (!html.includes("Existing username/password accounts can still log in") ||
    !html.includes("continue with Google") ||
    !html.includes("try Combinze as a guest") ||
    !html.includes("signInWithPassword")) {
  throw new Error("Existing username login, Google, and guest mode must remain available during the beta");
}
if (!html.includes("Existing username/password accounts can still log in") ||
    !html.includes("continue with Google") ||
    !html.includes("try Combinze as a guest")) {
  throw new Error("The beta login screen must explain the available account-entry paths");
}

const googleAuthStart = html.indexOf('document.getElementById("googleAuth").addEventListener("click"');
const googleAuthEnd = html.indexOf("async function usernameAlias", googleAuthStart);
const googleAuthHandler = googleAuthStart >= 0 && googleAuthEnd > googleAuthStart
  ? html.slice(googleAuthStart, googleAuthEnd)
  : "";
if (!googleAuthHandler.includes('signInWithOAuth({provider:"google"') ||
    !googleAuthHandler.includes("redirectTo:location.origin+location.pathname") ||
    !googleAuthHandler.includes('queryParams:{prompt:"select_account"}')) {
  throw new Error("Google OAuth must return to the current app URL and request account selection");
}

const memoryLoadStart = html.indexOf("async function syncSquadMemory(){");
const memoryClearStart = html.indexOf("async function clearAllSquadMemory(){");
const memoryUpdateStart = html.indexOf("async function updateCloudSquadMemory", memoryClearStart);
const memoryLoadBody = html.slice(memoryLoadStart, memoryClearStart);
const memoryClearBody = html.slice(memoryClearStart, memoryUpdateStart);
if (memoryLoadStart < 0 || memoryClearStart < 0 || memoryUpdateStart < 0 ||
    !html.includes("let squadMemoryLoadTask=null;") ||
    !html.includes("let squadMemoryRevision=0;") ||
    !memoryLoadBody.includes("squadMemoryLoadTask=task;") ||
    !memoryLoadBody.includes("revision!==squadMemoryRevision") ||
    !memoryClearBody.includes("squadMemoryRevision+=1;") ||
    !memoryClearBody.includes("if(squadMemoryLoadTask)await squadMemoryLoadTask;") ||
    !memoryClearBody.includes("if(squadMemorySyncTask)await squadMemorySyncTask;") ||
    !memoryClearBody.includes("await Promise.all(pendingMutations);") ||
    !html.includes("let squadMemoryMutationTasks=new Set();") ||
    !html.includes("function trackSquadMemoryMutation(promise)") ||
    !html.includes("trackSquadMemoryMutation(fetch(") ||
    !html.includes("revision!==squadMemoryRevision") ||
    !memoryClearBody.includes("if(accountStorageId!==scope)throw new Error(") ||
    !html.includes("function writeSquadMemory(v){if(squadMemoryClearLock)return false;") ||
    !html.includes("revision!==squadMemoryRevision") ||
    !html.includes("Saved memories are being cleared. Please wait.")) {
  throw new Error("Bulk Squad memory clearing must invalidate stale loads/edits and wait for in-flight sync work");
}

if (!html.includes("let squadMemoryMutationLock=false;") ||
    !html.includes("if(squadMemoryMutationLock){squadMemorySyncAgain=true;return;}") ||
    !html.includes("await beginSquadMemoryMutation(scope,revision)") ||
    !html.includes("function releaseSquadMemoryMutation()") ||
    !html.includes("squadMemorySyncAgain=false;squadMemoryClearLock=false;")) {
  throw new Error("Single-item Squad memory changes must serialize against background uploads and preserve bulk-clear cancellation");
}
