import { readFileSync } from "node:fs";
const migration = readFileSync("migrations/20261216211650_restrict_legacy_admin_overview.sql", "utf8");
const repeatedMigration = readFileSync("migrations/20261216211653_restrict_legacy_admin_overview.sql", "utf8");
const index = readFileSync("index.html", "utf8");
const admin = readFileSync("admin.html", "utf8");
const worker = readFileSync("worker.js", "utf8");
const fail = (message) => { throw new Error("Admin security validation failed: " + message); };

if (!migration.includes("revoke all on function public.combinze_admin_overview() from public, anon, authenticated;")) fail("browser roles must lose execute access to the legacy admin overview RPC");
if (!migration.includes("grant execute on function public.combinze_admin_overview() to service_role;")) fail("the legacy RPC must remain available only to the trusted service role");
if (!migration.includes("comment on function public.combinze_admin_overview()")) fail("the restricted function must document its server-only purpose");
if (!repeatedMigration.includes("revoke all on function public.combinze_admin_overview() from public, anon, authenticated;")) fail("the repeated applied migration record must also remain represented locally");
if (index.includes("combinze_admin_overview")) fail("the frontend must not call the legacy privileged RPC");
if (!index.includes('if(view==="admin"){window.location.href="./admin.html";return;}')) fail("the workspace admin entry must continue to route to the dedicated Admin page");
if (!admin.includes('ROUTER+"/admin/overview"')) fail("the dedicated Admin page must use the authenticated Agent Router endpoint");
if (!admin.includes('Authorization:"Bearer "+data.session.access_token')) fail("the Admin page must send the signed-in user's bearer token");
const feedbackRouteStart = worker.indexOf('if(request.method==="GET"&&url.pathname==="/admin/feedback")');
const feedbackRouteEnd = worker.indexOf('if(request.method==="GET"&&url.pathname==="/admin/analytics")', feedbackRouteStart);
const feedbackRoute = feedbackRouteStart >= 0 && feedbackRouteEnd > feedbackRouteStart
  ? worker.slice(feedbackRouteStart, feedbackRouteEnd)
  : "";
if (!feedbackRoute) fail("the admin feedback endpoint must remain present as a bounded route");
if (!feedbackRoute.includes('Authorization")') || !feedbackRoute.includes('auth/v1/user')) fail("the feedback endpoint must verify the Supabase bearer session");
if (!feedbackRoute.includes('admin_members?user_id=eq.') || !feedbackRoute.includes('!members.length')) fail("the feedback endpoint must verify admin membership before reading submissions");
if (!feedbackRoute.includes('This account is not authorized to view feedback.') || !feedbackRoute.includes('},403,origin)')) fail("non-admin accounts must be denied before inbox data is returned");
if (!feedbackRoute.includes('SELECT id,category,rating,message,created_at FROM feedback_submissions ORDER BY created_at DESC LIMIT 50')) fail("the inbox must return only the intended fields and at most 50 recent submissions");
if (!feedbackRoute.includes('json({feedback:result.results||[]},200,origin)')) fail("the inbox response must use its documented feedback collection shape");
if (feedbackRoute.includes("SELECT * FROM feedback_submissions")) fail("the inbox must not return unrestricted feedback table rows");
console.log("Admin overview and feedback-inbox security checks passed.");
