import { CustomWebAppsPageContent } from "@/components/sections/custom-web-apps-page";
import { getContent } from "@/lib/i18n";
import { createPageMetadata } from "@/lib/metadata";

const page = getContent("en").pages.customWebApps;

export const metadata = createPageMetadata({
  title: page.meta.title,
  description: page.meta.description,
  path: "/solutions/custom-web-apps",
  locale: "en",
  pageKey: "customWebApps",
  hrefLang: true,
});

export default function CustomWebAppsPage() {
  return <CustomWebAppsPageContent />;
}
