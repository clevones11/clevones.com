import { readdirSync } from "node:fs";
import { join } from "node:path";

import { expect, test } from "./test";

/** The Evidence page says quality is « not shown by invented certifications ». */
const EVIDENCE_PATHS = ["/preuves", "/evidence"];

/** Every static page of the public route group, read from the file system so a new page is covered. */
function staticPublicPaths(): string[] {
  const root = join(process.cwd(), "app", "(public)");
  return readdirSync(root, { recursive: true, encoding: "utf8" })
    .filter((file) => /(^|\/)page\.tsx$/.test(file) && !file.includes("["))
    .map((file) => `/${file.replace(/\/?page\.tsx$/, "")}`);
}

test("no public page mentions a certification, nor links to btlearn.org", async ({ request }) => {
  test.setTimeout(120_000);
  const sitemap = await (await request.get("/sitemap.xml")).text();
  const listed = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1]).pathname);
  const paths = [...new Set([...staticPublicPaths(), ...listed])];
  expect(listed.length).toBeGreaterThan(30);
  expect(paths).toEqual(expect.arrayContaining(["/", "/en", "/ecosysteme", "/ecosystem", ...EVIDENCE_PATHS]));

  for (const path of paths) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    // Whole document: visible text, metadata and structured data.
    const html = await response.text();
    expect(html, path).toContain("Btlearn");
    expect(html.match(/.{0,60}btlearn\.org.{0,20}/i)?.[0], `${path}: btlearn.org link`).toBeUndefined();
    if (!EVIDENCE_PATHS.includes(path)) {
      expect(html.match(/.{0,60}certifi.{0,20}/i)?.[0], `${path}: « certifi »`).toBeUndefined();
    }
  }
});
