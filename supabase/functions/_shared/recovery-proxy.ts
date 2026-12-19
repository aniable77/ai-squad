export interface VerifiedRecoveryProxy {
  ip: string;
  nonce: string;
  expiresAt: string;
}

/** Verify the proxy envelope without consuming its nonce or making network calls. */
export async function verifyRecoveryProxySignature(
  req: Request,
  rawBody: string,
  expectedPath: string,
  secret: string | undefined,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<VerifiedRecoveryProxy | null> {
  const timestamp = req.headers.get("x-recovery-proxy-timestamp") || "";
  const nonce = req.headers.get("x-recovery-proxy-nonce") || "";
  const ip = req.headers.get("x-recovery-proxy-ip") || "";
  const authorization = req.headers.get("authorization") || "";
  const signature = req.headers.get("x-recovery-proxy-signature") || "";
  const seconds = Number(timestamp);
  // Supabase may expose the function-relative pathname inside Edge Runtime;
  // normalize the public gateway prefix when it is present.
  const requestPath = new URL(req.url).pathname;
  const path = requestPath.startsWith("/functions/v1/")
    ? requestPath.slice("/functions/v1".length)
    : requestPath;

  if (!secret || new TextEncoder().encode(secret).length < 32 ||
      path !== expectedPath || req.method !== "POST" ||
      !/^\d{10}$/.test(timestamp) || !Number.isSafeInteger(seconds) ||
      Math.abs(nowSeconds - seconds) > 60 ||
      !/^[0-9a-f]{48}$/.test(nonce) || !/^[0-9a-f]{64}$/.test(signature) ||
      !ip || ip.length > 64 || /[ ,\t\r\n\u0000]/.test(ip)) return null;

  const digest = new Uint8Array(await crypto.subtle.digest(
    "SHA-256", new TextEncoder().encode(rawBody),
  ));
  const bodyHash = [...digest].map(x => x.toString(16).padStart(2, "0")).join("");
  const authorizationDigest = new Uint8Array(await crypto.subtle.digest(
    "SHA-256", new TextEncoder().encode(authorization),
  ));
  const authorizationHash = [...authorizationDigest].map(x => x.toString(16).padStart(2, "0")).join("");
  const canonical = ["POST", path, timestamp, nonce, bodyHash, authorizationHash, ip].join("\n");
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["verify"],
  );
  const sigBytes = new Uint8Array(signature.match(/../g)!.map(x => parseInt(x, 16)));
  if (!await crypto.subtle.verify("HMAC", key, sigBytes, new TextEncoder().encode(canonical))) return null;

  return { ip, nonce, expiresAt: new Date((seconds + 120) * 1000).toISOString() };
}
