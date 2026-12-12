import { ExpertisePageSections } from "@/components/sections/expertise-page";
import { getContent } from "@/lib/i18n";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata({
  ...getContent("fr").pages.websites.meta,
  path: "/domaines/sites-web",
  locale: "fr",
  pageKey: "websites",
  hrefLang: true,
});

export default function SitesWebPage() {
  return <ExpertisePageSections expertise="websites" />;
}
