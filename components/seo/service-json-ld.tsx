import { company, companyStreetAddress } from "@/lib/constants/company";
import { serializeJsonForScript } from "@/lib/security/headers";
import { getRequestNonce } from "@/lib/security/nonce";
import { siteConfig } from "@/lib/site";

type ServiceJsonLdProps = {
  name: string;
  serviceType: string;
  description: string;
  audience: string;
  path: string;
  locale: "en" | "fr";
};

/**
 * Schema.org Service provided by CLEVONE SARL (same legal identity as the
 * site-wide Organization JSON-LD). No price or offer is published.
 */
export async function ServiceJsonLd({
  name,
  serviceType,
  description,
  audience,
  path,
  locale,
}: ServiceJsonLdProps) {
  const nonce = await getRequestNonce();
  const schema = {
    "@context": "https://schema.org",
    "@type": "Service",
    name,
    serviceType,
    description,
    url: new URL(path, siteConfig.url).toString(),
    inLanguage: locale === "fr" ? "fr-FR" : "en-US",
    audience: { "@type": "BusinessAudience", name: audience },
    areaServed: { "@type": "Country", name: company.address.countryEn },
    provider: {
      "@type": "Organization",
      name: company.legalName,
      url: company.website,
      telephone: company.phone.href.replace("tel:", ""),
      address: {
        "@type": "PostalAddress",
        streetAddress: companyStreetAddress,
        addressLocality: company.address.city,
        addressRegion: company.address.region,
        addressCountry: company.address.countryCode,
      },
    },
  };

  return (
    <script
      type="application/ld+json"
      nonce={nonce}
      dangerouslySetInnerHTML={{ __html: serializeJsonForScript(schema) }}
    />
  );
}
