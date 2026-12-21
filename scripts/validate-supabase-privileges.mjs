import { readFileSync } from "node:fs";

const sql = readFileSync(
  "supabase/migrations/20261221203113_harden_public_table_privileges.sql",
  "utf8"
).toLowerCase().replace(/\s+/g, " ");

const requiredTables = [
  "public.conversations",
  "public.projects",
  "public.squad_memories",
  "public.admin_members",
  "public.app_control",
  "public.username_signup_attempts"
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

const revokeStart = sql.indexOf("revoke all privileges on table");
const revokeEnd = sql.indexOf(";", revokeStart);
const revokeBlock = revokeStart >= 0 ? sql.slice(revokeStart, revokeEnd + 1) : "";
if (!revokeBlock) fail("the migration must explicitly revoke existing client table grants");
for (const table of requiredTables) {
  if (!revokeBlock.includes(table)) fail("missing least-privilege reset for " + table);
}
if (!/from anon, authenticated, public;/.test(revokeBlock)) {
  fail("the reset must remove direct anon/authenticated and PUBLIC privileges");
}

const crud = sql.match(/grant select, insert, update, delete on table([\s\S]*?)to authenticated;/);
if (!crud) fail("authenticated users must retain normal cloud-data CRUD");
for (const table of ["public.conversations", "public.projects", "public.squad_memories"]) {
  if (!crud[1].includes(table)) fail("authenticated CRUD missing for " + table);
}
if (!sql.includes("grant select on table public.admin_members to authenticated;")) {
  fail("authenticated users must retain own-membership SELECT access");
}
if (!sql.includes("grant select on table public.app_control to anon;")) {
  fail("guest clients must retain public emergency-status SELECT access");
}
if (!sql.includes("grant select, update on table public.app_control to authenticated;")) {
  fail("authenticated admin controls must retain SELECT/UPDATE privileges");
}
if (/grant[^;]*(truncate|trigger|references|maintain)/i.test(sql)) {
  fail("no non-row-level client privileges may be re-granted");
}
if (/disable row level security|drop policy/i.test(sql)) {
  fail("this migration must preserve the existing RLS policy layer");
}

console.log("Supabase application-table privileges: explicit least-privilege grants validated.");
