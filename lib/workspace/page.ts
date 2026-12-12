import "server-only";

import type { Metadata } from "next";
import { headers } from "next/headers";

import { getLocaleFromHeaders } from "@/lib/i18n/request";
import { getWorkspaceContent } from "@/lib/workspace/content";

export async function getWorkspacePage() {
  const locale = getLocaleFromHeaders(await headers());
  return { locale, t: getWorkspaceContent(locale) };
}

export const workspaceMetadata: Metadata = {
  title: { absolute: "CLEVONE – Espace équipe" },
  description: "Espace interne CLEVONE.",
  robots: { index: false, follow: false },
  // Nothing of the public site's canonical, social or language metadata.
  alternates: {},
  openGraph: null,
  twitter: null,
  keywords: null,
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** First value only; repeated parameters are ignored. */
export async function readQuery(searchParams: SearchParams) {
  const params = await searchParams;
  return (name: string): string | undefined => {
    const value = params[name];
    return typeof value === "string" ? value : undefined;
  };
}
export type PageQuery = { searchParams: SearchParams };
