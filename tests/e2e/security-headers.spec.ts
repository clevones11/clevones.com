import { expect, test } from "./test";

const PAGES = ["/", "/en", "/admin/login", "/sign-in"] as const;
const PRIVATE = new Set(["/admin/login", "/sign-in", "/api/initiative-submission"]);

function expectBaseline(headers: Record<string, string>, path: string) {
  expect(headers["x-content-type-options"], path).toBe("nosniff");
  expect(headers["referrer-policy"], path).toBe("strict-origin-when-cross-origin");
  expect(headers["x-frame-options"], path).toBe("DENY");
  expect(headers["cross-origin-opener-policy"], path).toBe("same-origin");
  expect(headers["cross-origin-resource-policy"], path).toBe("same-origin");
  expect(headers["permissions-policy"], path).toContain("camera=()");
  expect(headers["x-powered-by"], path).toBeUndefined();

  const csp =
    headers["content-security-policy"] ?? headers["content-security-policy-report-only"];
  expect(csp, `${path} CSP`).toBeTruthy();
  expect(csp).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("object-src 'none'");
  expect(csp).toContain("base-uri 'self'");
  expect(csp).toContain("form-action 'self'");

  if (PRIVATE.has(path)) {
    expect(headers["cache-control"], `${path} cache`).toContain("no-store");
  }
}

test.describe("security headers", () => {
  for (const path of PAGES) {
    test(`page ${path} carries the security headers and a nonce on its scripts`, async ({
      page,
    }) => {
      const response = await page.goto(path);
      expect(response, path).not.toBeNull();
      const headers = response!.headers();
      expectBaseline(headers, path);

      const csp =
        headers["content-security-policy"] ?? headers["content-security-policy-report-only"];
      const nonce = /'nonce-([^']+)'/.exec(csp ?? "")?.[1];
      expect(nonce).toBeTruthy();

      // Every <script> rendered by the server carries the request nonce.
      // (Chunks loaded later by those scripts are trusted via 'strict-dynamic'
      // and legitimately have no nonce, so the hydrated DOM is not checked.)
      const html = await response!.text();
      const tags = [...html.matchAll(/<script\b([^>]*)>/gi)].map((match) => match[1] ?? "");
      expect(tags.length).toBeGreaterThan(0);
      for (const attributes of tags) {
        const scriptNonce = /\bnonce="([^"]*)"/.exec(attributes)?.[1];
        expect(scriptNonce, `<script${attributes.slice(0, 120)}> on ${path}`).toBe(nonce);
      }
    });
  }

  test("API route /api/initiative-submission carries the headers", async ({ request }) => {
    const response = await request.get("/api/initiative-submission");
    expectBaseline(response.headers(), "/api/initiative-submission");
  });

  test("the nonce changes on every request", async ({ request }) => {
    const cspOf = (headers: Record<string, string>) =>
      headers["content-security-policy"] ?? headers["content-security-policy-report-only"] ?? "";
    const first = cspOf((await request.get("/")).headers());
    const second = cspOf((await request.get("/")).headers());
    expect(first).not.toBe("");
    expect(first).not.toBe(second);
  });
});
