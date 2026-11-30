import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  buildContentSecurityPolicy,
  buildResponseSecurityHeaders,
  buildStaticSecurityHeaders,
  cspHeaderName,
  generateNonce,
  isCspReportOnly,
  isNoStorePath,
  isProductionEnv,
  serializeJsonForScript,
} from "@/lib/security/headers";

function directives(csp: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const part of csp.split(";")) {
    const [name, ...rest] = part.trim().split(/\s+/);
    if (name) map.set(name, rest.join(" "));
  }
  return map;
}

describe("security headers", () => {
  it("generates distinct base64 nonces of 128 bits", () => {
    const a = generateNonce();
    const b = generateNonce();
    assert.notEqual(a, b);
    assert.match(a, /^[A-Za-z0-9+/]{22}==$/);
    assert.equal(Buffer.from(a, "base64").length, 16);
  });

  it("builds a strict production CSP with nonce and strict-dynamic", () => {
    const csp = directives(
      buildContentSecurityPolicy({ nonce: "abc123", isProduction: true }),
    );
    assert.equal(csp.get("default-src"), "'self'");
    assert.equal(csp.get("script-src"), "'self' 'nonce-abc123' 'strict-dynamic'");
    assert.equal(csp.get("style-src"), "'self' 'unsafe-inline'");
    assert.equal(csp.get("img-src"), "'self' data: blob:");
    assert.equal(csp.get("font-src"), "'self'");
    assert.equal(csp.get("connect-src"), "'self'");
    assert.equal(csp.get("object-src"), "'none'");
    assert.equal(csp.get("base-uri"), "'self'");
    assert.equal(csp.get("form-action"), "'self'");
    assert.equal(csp.get("frame-ancestors"), "'none'");
    assert.equal(csp.has("upgrade-insecure-requests"), true);
    assert.doesNotMatch(csp.get("script-src") ?? "", /unsafe-inline|unsafe-eval/);
  });

  it("only relaxes eval and websockets for next dev", () => {
    const csp = directives(
      buildContentSecurityPolicy({ nonce: "n", isProduction: false }),
    );
    assert.match(csp.get("script-src") ?? "", /'unsafe-eval'/);
    assert.match(csp.get("connect-src") ?? "", /ws:/);
    assert.doesNotMatch(csp.get("connect-src") ?? "", /localhost|127\./);
    assert.equal(csp.has("upgrade-insecure-requests"), false);
  });

  it("never puts a loopback alias or dev relaxation in the production CSP", () => {
    // Test/dev variables must not matter: only NODE_ENV decides.
    const env = {
      NODE_ENV: "production",
      X200_E2E: "1",
      CI: "true",
      APP_ORIGIN: "http://localhost:3000",
      X200_LOCAL_ALLOWED_ORIGINS: "http://127.0.0.1:3000",
    } as unknown as NodeJS.ProcessEnv;
    assert.equal(isProductionEnv(env), true);
    for (const reportOnly of [false, true]) {
      const headers = buildResponseSecurityHeaders({
        nonce: "n", pathname: "/portal", isProduction: isProductionEnv(env), reportOnly,
      });
      const csp = headers[cspHeaderName(reportOnly)] ?? "";
      assert.ok(csp);
      assert.doesNotMatch(csp, /localhost|127\.|\[::1\]|0\.0\.0\.0|\bwss?:|unsafe-eval|http:/i);
      assert.equal(directives(csp).get("connect-src"), "'self'");
    }
    for (const NODE_ENV of ["development", "test"]) {
      assert.equal(isProductionEnv({ NODE_ENV } as NodeJS.ProcessEnv), false);
    }
  });

  it("sends HSTS only in production, without preload", () => {
    const prod = buildStaticSecurityHeaders({ isProduction: true });
    const dev = buildStaticSecurityHeaders({ isProduction: false });
    const hsts = prod.find((h) => h.key === "Strict-Transport-Security");
    assert.equal(hsts?.value, "max-age=31536000; includeSubDomains");
    assert.doesNotMatch(hsts?.value ?? "", /preload/);
    assert.equal(dev.some((h) => h.key === "Strict-Transport-Security"), false);
  });

  it("always sends the baseline browser headers", () => {
    const map = new Map(
      buildStaticSecurityHeaders({ isProduction: false }).map((h) => [h.key, h.value]),
    );
    assert.equal(map.get("X-Content-Type-Options"), "nosniff");
    assert.equal(map.get("Referrer-Policy"), "strict-origin-when-cross-origin");
    assert.equal(map.get("X-Frame-Options"), "DENY");
    assert.equal(map.get("Cross-Origin-Opener-Policy"), "same-origin");
    assert.equal(map.get("Cross-Origin-Resource-Policy"), "same-origin");
    assert.match(map.get("Permissions-Policy") ?? "", /camera=\(\).*interest-cohort=\(\)/);
  });

  it("adds no-store on private paths only", () => {
    for (const path of ["/admin", "/admin/login", "/portal", "/portal/payments", "/api/initiative-submission", "/sign-in"]) {
      assert.equal(isNoStorePath(path), true, path);
    }
    for (const path of ["/", "/en", "/administration", "/apiary", "/contact"]) {
      assert.equal(isNoStorePath(path), false, path);
    }
    const priv = buildResponseSecurityHeaders({ nonce: "n", pathname: "/admin/login", isProduction: true });
    const pub = buildResponseSecurityHeaders({ nonce: "n", pathname: "/", isProduction: true });
    assert.equal(priv["Cache-Control"], "no-store, max-age=0");
    assert.equal(pub["Cache-Control"], undefined);
    assert.ok(pub["Content-Security-Policy"]);
  });

  it("switches to report-only only when CSP_REPORT_ONLY is set", () => {
    assert.equal(cspHeaderName(false), "Content-Security-Policy");
    assert.equal(cspHeaderName(true), "Content-Security-Policy-Report-Only");
    assert.equal(isCspReportOnly({ NODE_ENV: "test" }), false);
    assert.equal(isCspReportOnly({ NODE_ENV: "test", CSP_REPORT_ONLY: "1" }), true);
    const headers = buildResponseSecurityHeaders({ nonce: "n", pathname: "/", isProduction: false, reportOnly: true });
    assert.ok(headers["Content-Security-Policy-Report-Only"]);
    assert.equal(headers["Content-Security-Policy"], undefined);
  });

  it("serialises JSON-LD without a way to close the script element", () => {
    const out = serializeJsonForScript({ name: "</script><script>alert(1)</script>&" });
    assert.doesNotMatch(out, /<\/script/i);
    assert.doesNotMatch(out, /[<>&]/);
    assert.deepEqual(JSON.parse(out), { name: "</script><script>alert(1)</script>&" });
  });
});
