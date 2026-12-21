import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const path = "supabase/migrations/20261221225716_harden_public_function_privileges.sql";
const sql = readFileSync(path, "utf8").toLowerCase().replace(/\s+/g, " ");

assert.match(
  sql,
  /alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated, public;/
);
assert.doesNotMatch(sql, /alter default privileges for role supabase_admin/i);
assert.doesNotMatch(sql, /drop function|revoke execute on function public\./i);
assert.doesNotMatch(sql, /grant execute[^;]*to (anon|authenticated|public)/i);


const globalPath = "supabase/migrations/20261221225818_revoke_global_public_function_execute.sql";
const globalSql = readFileSync(globalPath, "utf8").toLowerCase().replace(/\\s+/g, " ");
assert.match(
  globalSql,
  /alter default privileges for role postgres revoke execute on functions from public;/
);
assert.doesNotMatch(globalSql, /alter default privileges for role supabase_admin/i);
assert.doesNotMatch(globalSql, /drop function|revoke execute on function public\\./i);

console.log("Supabase future public-function defaults: client EXECUTE grants are revoked; existing functions are untouched.");
