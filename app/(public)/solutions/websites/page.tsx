import { ExpertisePageSections } from "@/components/sections/expertise-page";
import { getContent } from "@/lib/i18n";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata({
  ...getContent("en").pages.websites.meta,
  path: "/solutions/websites",
  locale: "en",
  pageKey: "websites",
  hrefLang: true,
});

export default function WebsitesPage() {
  return <ExpertisePageSections expertise="websites" />;
}
