import { readFileSync } from "node:fs";
const migration = readFileSync("migrations/20261216211650_restrict_legacy_admin_overview.sql", "utf8");
const repeatedMigration = readFileSync("migrations/20261216211653_restrict_legacy_admin_overview.sql", "utf8");
const index = readFileSync("index.html", "utf8");
const admin = readFileSync("admin.html", "utf8");
const fail = (message) => { throw new Error("Admin overview security validation failed: " + message); };

if (!migration.includes("revoke all on function public.combinze_admin_overview() from public, anon, authenticated;")) fail("browser roles must lose execute access to the legacy admin overview RPC");
if (!migration.includes("grant execute on function public.combinze_admin_overview() to service_role;")) fail("the legacy RPC must remain available only to the trusted service role");
if (!migration.includes("comment on function public.combinze_admin_overview()")) fail("the restricted function must document its server-only purpose");
if (!repeatedMigration.includes("revoke all on function public.combinze_admin_overview() from public, anon, authenticated;")) fail("the repeated applied migration record must also remain represented locally");
if (index.includes("combinze_admin_overview")) fail("the frontend must not call the legacy privileged RPC");
if (!index.includes('if(view==="admin"){window.location.href="./admin.html";return;}')) fail("the workspace admin entry must continue to route to the dedicated Admin page");
if (!admin.includes('ROUTER+"/admin/overview"')) fail("the dedicated Admin page must use the authenticated Agent Router endpoint");
if (!admin.includes('Authorization:"Bearer "+data.session.access_token')) fail("the Admin page must send the signed-in user's bearer token");
console.log("Admin overview security checks passed.");
