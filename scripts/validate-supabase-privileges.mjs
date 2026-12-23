import { readFileSync } from "node:fs";

const sql = readFileSync(
  "supabase/migrations/20261221203113_harden_public_table_privileges.sql",
  "utf8"
).toLowerCase().replace(/\s+/g, " ");

const requiredTables = [
  "conversations",
  "projects",
  "squad_memories",
  "admin_members",
  "app_control",
  "username_signup_attempts"
];
const fail = (message) => {
  throw new Error("Supabase table-privilege validation failed: " + message);
};

if (!sql.includes(
  "alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated, public;"
)) {
  fail("future postgres-owned public tables must not inherit broad client-role grants");
}
if (sql.includes("alter default privileges for role supabase_admin")) {
  fail("supabase_admin is an internal managed role; project migrations cannot alter its defaults");
}
if (!sql.includes("to_regclass(format('public.%i', table_name)) is not null")) {
  fail("the migration must skip app tables not yet present in isolated staging schemas");
}
for (const table of requiredTables) {
  if (!sql.includes("'" + table + "'")) {
    fail("missing conditional least-privilege handling for " + table);
  }
}
if (!sql.includes("revoke all privileges on table public.%i from anon, authenticated, public")) {
  fail("all direct client privileges must be removed from each existing app table");
}
if (!sql.includes("grant select, insert, update, delete on table public.%i to authenticated")) {
  fail("authenticated users must retain normal CRUD on owner-scoped user-data tables");
}

const userDataGrantSection = sql
  .split("-- cloud-synced user data remains owner-scoped by the existing rls policies")[1]
  ?.split("if to_regclass('public.admin_members')")[0] ?? "";
const grantArrayStart = userDataGrantSection.indexOf("foreach table_name in array array[");
const grantArrayEnd = userDataGrantSection.indexOf("] loop", grantArrayStart);
const grantArrayLiteral = grantArrayStart >= 0 && grantArrayEnd > grantArrayStart
  ? userDataGrantSection.slice(grantArrayStart, grantArrayEnd)
  : "";
const userDataGrantTables = [...grantArrayLiteral.matchAll(/'([^']+)'/g)].map((match) => match[1]);
if (JSON.stringify(userDataGrantTables) !== JSON.stringify([
  "conversations",
  "projects",
  "squad_memories"
])) {
  fail("only conversations, projects, and squad_memories may receive authenticated CRUD grants; signup attempts must remain server-only");
}
if (/\bgrant\b[^;]*\bon\s+(?:table\s+)?public\.username_signup_attempts\b[^;]*\bto\s+(?:anon|authenticated|public)\b/i.test(sql)) {
  fail("username_signup_attempts must remain unavailable to browser roles");
}
if (!sql.includes("grant select on table public.admin_members to authenticated")) {
  fail("authenticated users must retain own-membership SELECT access");
}
if (!sql.includes("grant select on table public.app_control to anon")) {
  fail("guest clients must retain public emergency-status SELECT access");
}
if (!sql.includes("grant select, update on table public.app_control to authenticated")) {
  fail("authenticated admins must retain emergency-status SELECT/UPDATE access");
}
if (/grant[^;]*(truncate|trigger|references|maintain)/i.test(sql)) {
  fail("no non-row-level client privileges may be re-granted");
}
if (/disable row level security|drop policy/i.test(sql)) {
  fail("this migration must preserve the existing RLS policy layer");
}

console.log("Supabase application-table privileges: explicit least-privilege grants validated.");
