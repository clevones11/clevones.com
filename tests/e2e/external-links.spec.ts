import { readdirSync } from "node:fs";
import { join } from "node:path";

import { lienExternePermis, siteExterneConnu } from "@/lib/constants/external-sites";

import { expect, test } from "./test";

/** Every static page of the public route group, read from the file system so a new page is covered. */
function staticPublicPaths(): string[] {
  const root = join(process.cwd(), "app", "(public)");
  return readdirSync(root, { recursive: true, encoding: "utf8" })
    .filter((file) => /(^|\/)page\.tsx$/.test(file) && !file.includes("["))
    .map((file) => `/${file.replace(/\/?page\.tsx$/, "")}`);
}

/** Absolute addresses of every <a href> in the rendered HTML. */
function absoluteLinks(html: string): string[] {
  return [...html.matchAll(/<a\b[^>]*?\shref="(https?:\/\/[^"]+)"/gi)].map((match) => match[1].replaceAll("&amp;", "&"));
}

test("no public page links to an external site absent from the list or offline", async ({ request }) => {
  test.setTimeout(120_000);
  const sitemap = await (await request.get("/sitemap.xml")).text();
  const listed = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1]).pathname);
  const paths = [...new Set([...staticPublicPaths(), ...listed])];
  expect(paths).toEqual(expect.arrayContaining(["/", "/en", "/ecosysteme", "/ecosystem"]));

  const forbidden: string[] = [];
  let external = 0;
  for (const path of paths) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    for (const url of absoluteLinks(await response.text())) {
      if (new URL(url).origin === new URL(response.url()).origin) continue;
      external += 1;
      if (!lienExternePermis(url)) {
        forbidden.push(`${path} → ${url} (${siteExterneConnu(url) ? "offline" : "not in lib/constants/external-sites.ts"})`);
      }
    }
  }
  expect(forbidden, forbidden.join("\n")).toEqual([]);
  // Contact (WhatsApp) and cited sources are still linked: the scan does see external links.
  expect(external).toBeGreaterThan(0);
});

test("ecosystem names offline sites as plain text with « bientôt » / « coming soon »", async ({ request }) => {
  for (const [path, mention] of [
    ["/ecosysteme", "bientôt"],
    ["/ecosystem", "coming soon"],
    ["/", "bientôt"],
    ["/en", "coming soon"],
  ] as const) {
    const html = await (await request.get(path)).text();
    for (const name of ["CLEVODIA", "CLEVONET", "BICUNI", "Btlearn"]) expect(html, `${path} ${name}`).toContain(name);
    expect(html, path).toContain(mention);
    for (const domain of ["clevones.media", "extranet.clevones.com", "bicuni.online"]) {
      expect(html.match(new RegExp(`<a\\b[^>]*${domain.replaceAll(".", "\\.")}[^>]*>`))?.[0], `${path}: link to ${domain}`).toBeUndefined();
    }
  }
});
