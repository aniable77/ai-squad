import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const sql = readFileSync("migrations/0000_usage_budget.sql", "utf8")
  .toLowerCase()
  .replace(/\\s+/g, " ");

assert.match(sql, /create table if not exists usage_daily/,
  "D1 baseline must create usage_daily idempotently");
assert.match(sql, /create table if not exists budget_settings/,
  "D1 baseline must create budget_settings idempotently");
assert.match(sql, /estimated_usd real not null default 0/,
  "usage_daily must track estimated AI usage");
assert.match(sql, /chat_requests integer not null default 0/,
  "usage_daily must track chat request totals");
assert.match(sql, /image_requests integer not null default 0/,
  "usage_daily must track image request totals");
assert.match(sql, /blocked_requests integer not null default 0/,
  "usage_daily must track blocked requests");
assert.match(sql, /daily_limit_usd real not null default 1\.0/,
  "budget_settings must have a safe default daily estimate limit");
assert.match(sql, /enabled integer not null default 1/,
  "budget_settings must preserve the enabled switch");
assert.match(sql, /insert or ignore into budget_settings/,
  "baseline must initialize exactly one default budget row without overwriting an operator's existing cap");

console.log("D1 baseline migration schema and idempotent budget seed validated.");
