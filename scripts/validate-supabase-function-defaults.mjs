import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const schemaPath = "supabase/migrations/20261221225716_harden_public_function_privileges.sql";
const schemaSql = readFileSync(schemaPath, "utf8").toLowerCase().replace(/\s+/g, " ");

assert.match(
  schemaSql,
  /alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated, public;/
);
assert.doesNotMatch(schemaSql, /alter default privileges for role supabase_admin/i);
assert.doesNotMatch(schemaSql, /drop function|revoke execute on function public\./i);
assert.doesNotMatch(schemaSql, /grant execute[^;]*to (anon|authenticated|public)/i);

const globalPath = "supabase/migrations/20261221225818_revoke_global_public_function_execute.sql";
const globalSql = readFileSync(globalPath, "utf8").toLowerCase().replace(/\s+/g, " ");

assert.ok(
  globalSql.includes("alter default privileges for role postgres revoke execute on functions from public;"),
  "future postgres-owned functions must not inherit PUBLIC EXECUTE"
);
assert.doesNotMatch(globalSql, /alter default privileges for role supabase_admin/i);
assert.doesNotMatch(globalSql, /drop function|revoke execute on function public\./i);
assert.doesNotMatch(globalSql, /grant execute[^;]*to (anon|authenticated|public)/i);

console.log("Supabase future public-function defaults: schema-specific and global client EXECUTE defaults are revoked; existing functions are untouched.");
