import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const path = "supabase/migrations/20261221214126_harden_public_sequence_privileges.sql";
const sql = readFileSync(path, "utf8").toLowerCase().replace(/\s+/g, " ");
const fail = message => { throw new Error("Supabase sequence-privilege validation failed: " + message); };

if (!sql.includes("revoke all privileges on all sequences in schema public from anon, authenticated, public;")) {
  fail("all existing public sequences must be closed to client roles");
}
if (!sql.includes("alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated, public;")) {
  fail("future postgres-owned public sequences must not inherit client grants");
}
if (/grant[^;]*(?:usage|select|update)[^;]*on\s+(?:all\s+)?sequences[^;]*to\s+(?:anon|authenticated)/i.test(sql)) {
  fail("no sequence privileges may be re-granted to client roles");
}
if (/alter\s+role|grant\s+.*supabase_admin|set\s+role/i.test(sql)) {
  fail("the migration must not attempt to administer Supabase-managed internal roles");
}
console.log("Supabase public sequence privileges: existing and future postgres-owned sequences are least-privilege.");
