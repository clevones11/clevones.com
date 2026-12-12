import { ExpertisePageSections } from "@/components/sections/expertise-page";
import { getContent } from "@/lib/i18n";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata({
  ...getContent("en").pages.cybersecurity.meta,
  path: "/solutions/cybersecurity",
  locale: "en",
  pageKey: "cybersecurity",
  hrefLang: true,
});

export default function CybersecurityPage() {
  return <ExpertisePageSections expertise="cybersecurity" />;
}
