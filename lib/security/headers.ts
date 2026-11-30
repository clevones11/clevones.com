/**
 * Security headers (browser layer).
 *
 * Pure functions, no Next.js import: they are shared by `middleware.ts`
 * (per-request CSP with a nonce) and `next.config.ts` (static headers on
 * every response, including `_next/static` assets the middleware skips).
 */

export const NONCE_HEADER = "x-nonce";

/**
 * Only switch for every development relaxation (eval, websockets, loopback
 * aliases): `NODE_ENV !== "production"`. No other variable is consulted.
 */
export function isProductionEnv(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV === "production";
}

export type CspOptions = {
  nonce: string;
  /** `NODE_ENV === "production"` */
  isProduction: boolean;
};

export type SecurityHeaderOptions = {
  isProduction: boolean;
};

/** 128-bit random nonce, base64 (Web Crypto: works in Node and edge). */
export function generateNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

/**
 * Strict CSP following the official Next.js App Router nonce pattern.
 *
 * `style-src 'unsafe-inline'` is kept on purpose: React renders `style={…}`
 * attributes (progress bars, dynamic widths) and `next/font` / `next dev`
 * inject `<style>` elements. A nonce cannot cover style *attributes*, and
 * adding a nonce to `style-src` would make browsers ignore `'unsafe-inline'`.
 * Scripts, the real XSS vector, stay nonce-only with `'strict-dynamic'`.
 */
export function buildContentSecurityPolicy({
  nonce,
  isProduction,
}: CspOptions): string {
  const scriptSrc = ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'"];
  if (!isProduction) {
    scriptSrc.push("'unsafe-eval'");
  }

  const connectSrc = ["'self'"];
  if (!isProduction) {
    // HMR websocket, and the loopback alias: in `next dev`, `NextURL`
    // rewrites 127.0.0.1 to `localhost` in middleware redirects, so an RSC
    // fetch on http://127.0.0.1 is redirected to http://localhost (a
    // different origin). Production hosts are never rewritten.
    connectSrc.push("ws:", "wss:", "http://localhost:*", "http://127.0.0.1:*");
  }

  const directives: string[] = [
    "default-src 'self'",
    `script-src ${scriptSrc.join(" ")}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src ${connectSrc.join(" ")}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "manifest-src 'self'",
    "worker-src 'self' blob:",
  ];
  if (isProduction) {
    directives.push("upgrade-insecure-requests");
  }

  return directives.join("; ");
}

/** CSP header name: report-only only when explicitly requested. */
export function cspHeaderName(reportOnly: boolean): string {
  return reportOnly
    ? "Content-Security-Policy-Report-Only"
    : "Content-Security-Policy";
}

export function isCspReportOnly(env: NodeJS.ProcessEnv = process.env): boolean {
  return ["1", "true", "yes", "on"].includes(
    String(env.CSP_REPORT_ONLY || "").toLowerCase(),
  );
}

/** Headers applied to every response (pages, API, static assets). */
export function buildStaticSecurityHeaders({
  isProduction,
}: SecurityHeaderOptions): Array<{ key: string; value: string }> {
  const headers = [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      value:
        "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
    },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
    { key: "X-Frame-Options", value: "DENY" },
  ];
  if (isProduction) {
    // No `preload` (owner decision S1).
    headers.push({
      key: "Strict-Transport-Security",
      value: "max-age=31536000; includeSubDomains",
    });
  }
  return headers;
}

/** Private surfaces: never stored by browsers or shared caches. */
export function isNoStorePath(pathname: string): boolean {
  return ["/admin", "/portal", "/api", "/sign-in", "/sign-out"].some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export const NO_STORE_VALUE = "no-store, max-age=0";

/**
 * Full header set for one dynamic response: static headers + CSP (+ no-store
 * on private paths). Returned as a plain record for easy testing.
 */
export function buildResponseSecurityHeaders(options: {
  nonce: string;
  pathname: string;
  isProduction: boolean;
  reportOnly?: boolean;
}): Record<string, string> {
  const record: Record<string, string> = {};
  for (const { key, value } of buildStaticSecurityHeaders(options)) {
    record[key] = value;
  }
  record[cspHeaderName(Boolean(options.reportOnly))] = buildContentSecurityPolicy(options);
  if (isNoStorePath(options.pathname)) {
    record["Cache-Control"] = NO_STORE_VALUE;
  }
  return record;
}

/**
 * Serialise JSON for an inline `<script type="application/ld+json">`:
 * `<`, `>`, `&` and line separators are escaped so a value can never close
 * the script element.
 */
export function serializeJsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(new RegExp(String.fromCharCode(0x2028), "g"), "\\u2028")
    .replace(new RegExp(String.fromCharCode(0x2029), "g"), "\\u2029");
}
