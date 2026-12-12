import { CustomWebAppsPageContent } from "@/components/sections/custom-web-apps-page";
import { getContent } from "@/lib/i18n";
import { createPageMetadata } from "@/lib/metadata";

const page = getContent("fr").pages.customWebApps;

export const metadata = createPageMetadata({
  title: page.meta.title,
  description: page.meta.description,
  path: "/domaines/applications-sur-mesure",
  locale: "fr",
  pageKey: "customWebApps",
  hrefLang: true,
});

export default function ApplicationsSurMesurePage() {
  return <CustomWebAppsPageContent />;
}
