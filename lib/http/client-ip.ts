/**
 * Single source of truth for the client IP address.
 *
 * `X-Forwarded-For` is a list the *client* starts: every proxy appends the
 * address it received the connection from. Only the entries added by our own
 * proxies can be trusted, so the client IP is the entry `TRUSTED_PROXY_HOPS`
 * positions from the right — never the first (leftmost) one.
 *
 *   client → Nginx → Next.js        TRUSTED_PROXY_HOPS=1 → last entry
 *   client → Cloudflare → Nginx → … TRUSTED_PROXY_HOPS=2 → second from right
 *
 * Without `TRUSTED_PROXY_HOPS`, `X-Forwarded-For` is ignored. `X-Real-IP` is
 * used only when `TRUST_X_REAL_IP=1` (the proxy must overwrite it). Otherwise
 * the neutral value `unknown` is returned: the contact form then shares one
 * bucket, and logins rely on the per-account limits only.
 */

export const UNKNOWN_CLIENT_IP = "unknown";

const MAX_TRUSTED_HOPS = 5;

type HeaderSource = Pick<Headers, "get">;

function parseTrustedHops(raw: string | undefined): number | null {
  if (!raw || !/^\d+$/.test(raw.trim())) {
    return null;
  }
  const hops = Number.parseInt(raw.trim(), 10);
  return hops >= 1 && hops <= MAX_TRUSTED_HOPS ? hops : null;
}

/** IPv4, IPv6 (optionally bracketed / with zone id) — nothing else. */
export function normalizeIp(value: string | null | undefined): string | null {
  if (!value) return null;
  let candidate = value.trim();
  if (candidate.startsWith("[") && candidate.includes("]")) {
    candidate = candidate.slice(1, candidate.indexOf("]"));
  }
  // IPv4 with a port (`1.2.3.4:5678`).
  const v4WithPort = /^(\d{1,3}(?:\.\d{1,3}){3}):\d{1,5}$/.exec(candidate);
  if (v4WithPort) {
    candidate = v4WithPort[1]!;
  }
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(candidate)) {
    return candidate.split(".").every((octet) => Number(octet) <= 255)
      ? candidate
      : null;
  }
  if (candidate.length <= 64 && /^[0-9a-fA-F:.]+(?:%[A-Za-z0-9_.-]+)?$/.test(candidate) && candidate.includes(":")) {
    return candidate.toLowerCase();
  }
  return null;
}

export function getClientIpFromHeaders(
  headers: HeaderSource,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const hops = parseTrustedHops(env.TRUSTED_PROXY_HOPS);
  if (hops !== null) {
    const chain = (headers.get("x-forwarded-for") ?? "")
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean);
    if (chain.length >= hops) {
      return normalizeIp(chain[chain.length - hops]) ?? UNKNOWN_CLIENT_IP;
    }
    return UNKNOWN_CLIENT_IP;
  }

  if (env.TRUST_X_REAL_IP === "1") {
    return normalizeIp(headers.get("x-real-ip")) ?? UNKNOWN_CLIENT_IP;
  }

  return UNKNOWN_CLIENT_IP;
}

export function getClientIp(
  request: Pick<Request, "headers">,
  env: NodeJS.ProcessEnv = process.env,
): string {
  return getClientIpFromHeaders(request.headers, env);
}

/** Audit column value: `null` instead of the neutral marker. */
export function clientIpForAudit(ip: string): string | null {
  return ip === UNKNOWN_CLIENT_IP ? null : ip;
}
