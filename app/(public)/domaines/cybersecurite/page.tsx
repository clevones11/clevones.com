import { ExpertisePageSections } from "@/components/sections/expertise-page";
import { getContent } from "@/lib/i18n";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata({
  ...getContent("fr").pages.cybersecurity.meta,
  path: "/domaines/cybersecurite",
  locale: "fr",
  pageKey: "cybersecurity",
  hrefLang: true,
});

export default function CybersecuritePage() {
  return <ExpertisePageSections expertise="cybersecurity" />;
}
