interface Env {
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  RECOVERY_PROXY_HMAC_SECRET: string;
  ALLOWED_ORIGIN?: string;
  RECOVERY_IP_LIMITER: DurableObjectNamespace<RecoveryIpRateLimiter>;
}
const enc = new TextEncoder();
const ORIGIN = "https://aniable77.github.io";
const MAX_BODY_BYTES = 4096;
const IP_LIMIT = 20;
const HOUR_MS = 60 * 60 * 1000;
const routes: Record<string, string> = {
  "/recovery/enroll": "/functions/v1/account-recovery-enroll",
  "/recovery/reset": "/functions/v1/account-recovery-reset",
};
const json = (body: unknown, status: number, origin = ORIGIN) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "authorization, content-type",
      "Vary": "Origin",
    },
  });
async function readLimited(req: Request): Promise<Uint8Array | null> {
  const declared = Number(req.headers.get("Content-Length") || 0);
  if (declared > MAX_BODY_BYTES) return null;
  if (!req.body) return new Uint8Array();
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { all.set(chunk, offset); offset += chunk.byteLength; }
  return all;
}
const hex = (bytes: Uint8Array) =>
  Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("");
async function sha(bytes: Uint8Array): Promise<string> {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)));
}
async function hmac(secret: string, value: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(value))));
}
function safeSupabaseOrigin(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" || url.search || url.hash) return null;
    return url.origin;
  } catch { return null; }
}

/**
 * One globally addressed object per source IP. It serializes a strict rolling
 * hour counter shared by both recovery paths. Only timestamps are stored;
 * the visitor IP is hashed before deriving this object's ID.
 */
export class RecoveryIpRateLimiter {
  private readonly ctx: DurableObjectState;

  constructor(ctx: DurableObjectState) {
    this.ctx = ctx;
    this.ctx.storage.sql.exec(
      "CREATE TABLE IF NOT EXISTS recovery_ip_events (ip_hash TEXT NOT NULL, created_at INTEGER NOT NULL)",
    );
    this.ctx.storage.sql.exec(
      "CREATE INDEX IF NOT EXISTS recovery_ip_events_ip_time_idx ON recovery_ip_events(ip_hash, created_at)",
    );
    this.ctx.storage.sql.exec(
      "CREATE INDEX IF NOT EXISTS recovery_ip_events_created_at_idx ON recovery_ip_events(created_at)",
    );
  }

  async fetch(request: Request): Promise<Response> {
    if (request.method !== "POST" || new URL(request.url).pathname !== "/consume") {
      return new Response("Not found", { status: 404 });
    }

    const ipHash = request.headers.get("X-Recovery-IP-Hash") || "";
    if (!/^[0-9a-f]{64}$/.test(ipHash)) {
      return Response.json({ error: "Invalid rate-limit key." }, { status: 400 });
    }

    const now = Date.now();
    const allowed = this.ctx.storage.transactionSync(() => {
      // One shared Durable Object bounds namespace growth. Expired rows for
      // every source IP are reaped before the per-IP count and insert.
      this.ctx.storage.sql.exec(
        "DELETE FROM recovery_ip_events WHERE created_at <= ?",
        now - HOUR_MS,
      );
      const count = this.ctx.storage.sql
        .exec<{ count: number }>(
          "SELECT COUNT(*) AS count FROM recovery_ip_events WHERE ip_hash = ? AND created_at > ?",
          ipHash,
          now - HOUR_MS,
        )
        .toArray()[0]?.count ?? 0;

      if (count >= IP_LIMIT) return false;

      this.ctx.storage.sql.exec(
        "INSERT INTO recovery_ip_events (ip_hash, created_at) VALUES (?, ?)",
        ipHash,
        now,
      );
      return true;
    });

    return Response.json({ allowed }, {
      status: allowed ? 200 : 429,
      headers: { "Cache-Control": "no-store" },
    });
  }
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const origin = env.ALLOWED_ORIGIN || ORIGIN;
    if (req.headers.get("Origin") !== origin) return json({ error: "Origin not allowed" }, 403, origin);
    const path = routes[new URL(req.url).pathname];
    if (!path) return json({ error: "Not found" }, 404, origin);
    if (req.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": origin,
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers": "authorization, content-type",
          "Vary": "Origin",
        },
      });
    }
    if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, origin);
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers.get("Content-Type") || "")) {
      return json({ error: "Content-Type must be application/json." }, 415, origin);
    }
    const body = await readLimited(req);
    if (body === null) return json({ error: "Request too large." }, 413, origin);

    // Trust only the visitor address set by Cloudflare at Worker ingress.
    const ip = req.headers.get("CF-Connecting-IP");
    if (!ip || ip.length > 64 || /[ ,\t\r\n\u0000]/.test(ip)) {
      return json({ error: "Recovery is temporarily unavailable." }, 503, origin);
    }
    if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY ||
        !env.RECOVERY_PROXY_HMAC_SECRET || enc.encode(env.RECOVERY_PROXY_HMAC_SECRET).length < 32) {
      return json({ error: "Recovery proxy is not configured." }, 503, origin);
    }
    const supabaseOrigin = safeSupabaseOrigin(env.SUPABASE_URL);
    if (!supabaseOrigin) return json({ error: "Recovery proxy is not configured." }, 503, origin);
    const auth = req.headers.get("Authorization");
    if (path.endsWith("account-recovery-enroll") && (!auth || !/^Bearer\s+\S+$/i.test(auth))) {
      return json({ error: "Sign in again and enter your current password." }, 401, origin);
    }

    // Fail closed if the shared global limiter is unavailable. A single
    // Durable Object stores per-IP hashes, avoiding unbounded object creation
    // when requests arrive from many different source IPs.
    try {
      const ipKey = await sha(enc.encode(ip.trim().toLowerCase()));
      // Route each hashed IP deterministically into one of 256 fixed shards.
// This avoids both per-IP namespace growth and a single global hot object.
      const shardId = "recovery-ip-shard-" + ipKey.slice(0, 2);
      const limiterId = env.RECOVERY_IP_LIMITER.idFromName(shardId);
      const limiter = env.RECOVERY_IP_LIMITER.get(limiterId);
      const limitResponse = await limiter.fetch(
        "https://recovery-rate-limit.internal/consume",
        { method: "POST", headers: { "X-Recovery-IP-Hash": ipKey } },
      );
      const decision = await limitResponse.json().catch(() => null) as { allowed?: boolean } | null;
      if (limitResponse.status === 429 || decision?.allowed === false) {
        return json({ error: "Too many recovery attempts. Try again later." }, 429, origin);
      }
      if (!limitResponse.ok || decision?.allowed !== true) {
        return json({ error: "Recovery is temporarily unavailable." }, 503, origin);
      }
    } catch {
      return json({ error: "Recovery is temporarily unavailable." }, 503, origin);
    }

    const timestamp = String(Math.floor(Date.now() / 1000));
    const nonce = hex(crypto.getRandomValues(new Uint8Array(24)));
    const bodyHash = await sha(body);
    const authorizationHash = await sha(enc.encode(auth || ""));
    const signaturePath = path.startsWith("/functions/v1/") ? path.slice("/functions/v1".length) : path;
    const signature = await hmac(
      env.RECOVERY_PROXY_HMAC_SECRET,
      ["POST", signaturePath, timestamp, nonce, bodyHash, authorizationHash, ip].join("\n"),
    );
    const headers = new Headers({
      "Content-Type": "application/json",
      "Origin": origin,
      "apikey": env.SUPABASE_ANON_KEY,
      "X-Recovery-Proxy-Timestamp": timestamp,
      "X-Recovery-Proxy-Nonce": nonce,
      "X-Recovery-Proxy-IP": ip,
      "X-Recovery-Proxy-Signature": signature,
    });
    if (auth) headers.set("Authorization", auth);
    try {
      const upstream = await fetch(supabaseOrigin + path, {
        method: "POST",
        headers,
        body,
        redirect: "manual",
        signal: AbortSignal.timeout(10_000),
      });
      return new Response(upstream.body, {
        status: upstream.status,
        headers: {
          "Content-Type": upstream.headers.get("Content-Type") || "application/json",
          "Cache-Control": "no-store",
          "Access-Control-Allow-Origin": origin,
          "Vary": "Origin",
        },
      });
    } catch {
      return json({ error: "Recovery is temporarily unavailable." }, 503, origin);
    }
  },
};
