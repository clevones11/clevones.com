import { ExpertisePageSections } from "@/components/sections/expertise-page";
import { getContent } from "@/lib/i18n";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata({
  ...getContent("en").pages.customWebApps.meta,
  path: "/solutions/custom-web-apps",
  locale: "en",
  pageKey: "customWebApps",
  hrefLang: true,
});

export default function CustomWebAppsPage() {
  return <ExpertisePageSections expertise="customWebApps" />;
}
