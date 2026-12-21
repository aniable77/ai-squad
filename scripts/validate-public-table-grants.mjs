import { readFileSync } from "node:fs";

const migration = readFileSync(
  "migrations/20261221234000_harden_public_table_grants.sql",
  "utf8"
).replace(/\s+/g, " ").toLowerCase();

const fail = (message) => {
  throw new Error("Public table grant validation failed: " + message);
};

const appTables = [
  "conversations",
  "projects",
  "squad_memories",
  "admin_members",
  "app_control",
  "username_signup_attempts"
];

for (const table of appTables) {
  const revoke = new RegExp(
    "revoke all privileges on table public\\." + table +
    " from public, anon, authenticated;"
  );
  if (!revoke.test(migration)) {
    fail(table + " must revoke inherited and direct client-role privileges before re-granting the minimum required access");
  }
}

for (const role of ["postgres", "supabase_admin"]) {
  const revokeDefaults = new RegExp(
    "alter default privileges for role " + role +
    " in schema public revoke all on tables from public, anon, authenticated;"
  );
  if (!revokeDefaults.test(migration)) {
    fail("future public tables created by " + role + " must not inherit broad client-role grants");
  }
}

for (const table of ["conversations", "projects", "squad_memories"]) {
  const grant = new RegExp(
    "grant select, insert, update, delete on table public\\." + table +
    " to authenticated;"
  );
  if (!grant.test(migration)) {
    fail(table + " must retain authenticated CRUD under owner-scoped RLS");
  }
}

if (!migration.includes("grant select on table public.admin_members to authenticated;")) {
  fail("admin_members must retain only self-row visibility for authenticated clients");
}
if (!migration.includes("grant select on table public.app_control to anon, authenticated;")) {
  fail("the public status view must retain its read-only app_control access");
}
if (!migration.includes("grant update on table public.app_control to authenticated;")) {
  fail("authenticated admins must retain the app_control update path");
}
if (!/grant all/.test(migration)) {
  fail("blanket grants are not permitted");
}
if (!/rls does not protect truncate/.test(migration)) {
  fail("the migration must document why TRUNCATE is explicitly removed");
}

console.log("Least-privilege public table grants and future-table defaults validated.");
