import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  UNKNOWN_CLIENT_IP,
  clientIpForAudit,
  getClientIp,
  getClientIpFromHeaders,
  normalizeIp,
} from "@/lib/http/client-ip";

function req(headers: Record<string, string>) {
  return new Request("http://localhost/api", { headers });
}

const env = (values: Record<string, string>) => values as NodeJS.ProcessEnv;

describe("client IP", () => {
  it("ignores a forged X-Forwarded-For when no proxy is trusted", () => {
    const ip = getClientIp(req({ "x-forwarded-for": "6.6.6.6" }), env({}));
    assert.equal(ip, UNKNOWN_CLIENT_IP);
  });

  it("takes the right-most hop behind one trusted proxy", () => {
    // Client forged "6.6.6.6"; Nginx appended the real peer 203.0.113.7.
    const ip = getClientIp(
      req({ "x-forwarded-for": "6.6.6.6, 203.0.113.7" }),
      env({ TRUSTED_PROXY_HOPS: "1" }),
    );
    assert.equal(ip, "203.0.113.7");
  });

  it("takes the n-th hop from the right behind n trusted proxies", () => {
    const ip = getClientIp(
      req({ "x-forwarded-for": "6.6.6.6, 198.51.100.4, 10.0.0.2" }),
      env({ TRUSTED_PROXY_HOPS: "2" }),
    );
    assert.equal(ip, "198.51.100.4");
  });

  it("cannot be steered by adding more forged entries", () => {
    for (const forged of ["1.1.1.1", "1.1.1.1, 2.2.2.2", "a, b, c, d, e, f"]) {
      const ip = getClientIp(
        req({ "x-forwarded-for": `${forged}, 203.0.113.7` }),
        env({ TRUSTED_PROXY_HOPS: "1" }),
      );
      assert.equal(ip, "203.0.113.7", forged);
    }
  });

  it("returns the neutral value when the chain is shorter than the hop count", () => {
    const ip = getClientIp(
      req({ "x-forwarded-for": "203.0.113.7" }),
      env({ TRUSTED_PROXY_HOPS: "2" }),
    );
    assert.equal(ip, UNKNOWN_CLIENT_IP);
  });

  it("rejects garbage instead of using it as a key", () => {
    for (const value of ["<script>", "999.1.1.1", "x".repeat(200), "1.2.3.4; DROP"]) {
      const ip = getClientIp(
        req({ "x-forwarded-for": value }),
        env({ TRUSTED_PROXY_HOPS: "1" }),
      );
      assert.equal(ip, UNKNOWN_CLIENT_IP, value);
    }
  });

  it("ignores invalid hop configuration", () => {
    for (const hops of ["0", "-1", "abc", "99", ""]) {
      const ip = getClientIp(
        req({ "x-forwarded-for": "203.0.113.7" }),
        env({ TRUSTED_PROXY_HOPS: hops }),
      );
      assert.equal(ip, UNKNOWN_CLIENT_IP, hops);
    }
  });

  it("uses X-Real-IP only when TRUST_X_REAL_IP=1", () => {
    const headers = { "x-real-ip": "203.0.113.9", "x-forwarded-for": "6.6.6.6" };
    assert.equal(getClientIp(req(headers), env({})), UNKNOWN_CLIENT_IP);
    assert.equal(getClientIp(req(headers), env({ TRUST_X_REAL_IP: "1" })), "203.0.113.9");
    assert.equal(getClientIp(req(headers), env({ TRUST_X_REAL_IP: "true" })), UNKNOWN_CLIENT_IP);
  });

  it("prefers TRUSTED_PROXY_HOPS over X-Real-IP", () => {
    const ip = getClientIpFromHeaders(
      new Headers({ "x-real-ip": "6.6.6.6", "x-forwarded-for": "203.0.113.7" }),
      env({ TRUSTED_PROXY_HOPS: "1", TRUST_X_REAL_IP: "1" }),
    );
    assert.equal(ip, "203.0.113.7");
  });

  it("normalises IPv4 with port and bracketed IPv6", () => {
    assert.equal(normalizeIp("203.0.113.7:4431"), "203.0.113.7");
    assert.equal(normalizeIp("[2001:DB8::1]:443"), "2001:db8::1");
    assert.equal(normalizeIp("2001:db8::1"), "2001:db8::1");
    assert.equal(normalizeIp("not-an-ip"), null);
  });

  it("stores null in the audit log for the neutral value", () => {
    assert.equal(clientIpForAudit(UNKNOWN_CLIENT_IP), null);
    assert.equal(clientIpForAudit("203.0.113.7"), "203.0.113.7");
  });
});
