import { test as base, expect } from "@playwright/test";

export { expect };
export type { Page } from "@playwright/test";

/** Chromium console text for a blocked or report-only CSP violation. */
export const CSP_VIOLATION_PATTERN = /Content Security Policy/i;

/**
 * Every e2e journey fails if the browser reports a Content-Security-Policy
 * violation (enforced or `[Report Only]`). This keeps the strict CSP honest
 * on the real flows instead of only on a dedicated headers test.
 */
export const test = base.extend<{ cspGuard: void }>({
  cspGuard: [
    async ({ page }, use) => {
      const violations: string[] = [];
      page.on("console", (message) => {
        const text = message.text();
        if (CSP_VIOLATION_PATTERN.test(text)) {
          violations.push(`${page.url()} :: ${text.slice(0, 400)}`);
        }
      });
      await use();
      expect(violations, "CSP violations reported by the browser").toEqual([]);
    },
    { auto: true },
  ],
});
