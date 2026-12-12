import { ExpertisePageSections } from "@/components/sections/expertise-page";
import { getContent } from "@/lib/i18n";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata({
  ...getContent("fr").pages.customWebApps.meta,
  path: "/domaines/applications-sur-mesure",
  locale: "fr",
  pageKey: "customWebApps",
  hrefLang: true,
});

export default function ApplicationsSurMesurePage() {
  return <ExpertisePageSections expertise="customWebApps" />;
}
