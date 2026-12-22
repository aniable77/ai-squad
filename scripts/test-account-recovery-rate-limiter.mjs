import assert from "node:assert/strict";
import { RecoveryIpRateLimiter } from "../cloudflare/account-recovery-proxy/src/index.ts";

const originalNow = Date.now;
let now = 1_800_000_000_000;
Date.now = () => now;

const events = [];
const sql = {
  exec(query, ...args) {
    const normalized = String(query).replace(/\s+/g, " ").trim().toLowerCase();

    if (normalized.startsWith("create table") || normalized.startsWith("create index")) {
      return { toArray: () => [] };
    }

    if (normalized.startsWith("delete from recovery_ip_events")) {
      const cutoff = args[0];
      for (let i = events.length - 1; i >= 0; i--) {
        if (events[i].created_at <= cutoff) events.splice(i, 1);
      }
      return { toArray: () => [] };
    }

    if (normalized.startsWith("select count(*) as count")) {
      const [ipHash, cutoff] = args;
      const count = events.filter(event =>
        event.ip_hash === ipHash && event.created_at > cutoff
      ).length;
      return { toArray: () => [{ count }] };
    }

    if (normalized.startsWith("insert into recovery_ip_events")) {
      events.push({ ip_hash: args[0], created_at: args[1] });
      return { toArray: () => [] };
    }

    throw new Error("Unexpected limiter SQL: " + normalized);
  },
};

const state = {
  storage: {
    sql,
    transactionSync(callback) { return callback(); },
  },
};

const request = (ipHash, path = "/consume", method = "POST") =>
  new Request("https://recovery-rate-limit.internal" + path, {
    method,
    headers: ipHash ? { "X-Recovery-IP-Hash": ipHash } : {},
  });

try {
  const limiter = new RecoveryIpRateLimiter(state);
  const ipA = "a".repeat(64);
  const ipB = "b".repeat(64);

  const firstTwenty = await Promise.all(
    Array.from({ length: 20 }, () => limiter.fetch(request(ipA))),
  );
  assert.equal(firstTwenty.filter(response => response.status === 200).length, 20,
    "the first 20 requests from one IP must be accepted");

  const twentyFirst = await limiter.fetch(request(ipA));
  assert.equal(twentyFirst.status, 429,
    "the 21st request from the same IP in one rolling hour must be rejected");

  const otherIp = await limiter.fetch(request(ipB));
  assert.equal(otherIp.status, 200,
    "one IP reaching its limit must not block a different IP");

  assert.equal(events.length, 21,
    "only accepted requests should be written to the shared event table");

  now += 60 * 60 * 1000 + 1;
  const afterWindow = await limiter.fetch(request(ipA));
  assert.equal(afterWindow.status, 200,
    "the original IP must receive a fresh allowance after one hour");
  assert.equal(events.length, 1,
    "the next request must prune expired events for every IP");

  const invalidKey = await limiter.fetch(request("not-a-hash"));
  assert.equal(invalidKey.status, 400, "invalid rate-limit keys must be rejected");

  const invalidPath = await limiter.fetch(request(ipA, "/wrong"));
  assert.equal(invalidPath.status, 404, "the Durable Object must expose only its internal consume path");

  const invalidMethod = await limiter.fetch(request(ipA, "/consume", "GET"));
  assert.equal(invalidMethod.status, 404, "the Durable Object must accept only POST");

  console.log("Account recovery shared Durable Object rate-limit tests passed.");
} finally {
  Date.now = originalNow;
}
