import { type ComponentPropsWithoutRef } from "react";

import { Container } from "@/components/ui/container";
import { Section } from "@/components/ui/section";
import { SectionHeading } from "@/components/ui/section-heading";
import { TEAM_USES_OWN_APPS } from "@/lib/constants/company";
import { expertiseSharedContent } from "@/lib/i18n/content/pages";
import { getLocaleContent } from "@/lib/i18n/get-locale-content";

/** « Nous appliquons chez nous ce que nous vendons » — home and expertise pages. */
export async function AppliedSecuritySection({
  tone = "elevated",
}: {
  tone?: ComponentPropsWithoutRef<typeof Section>["tone"];
}) {
  const { locale } = await getLocaleContent();
  const { applied } = expertiseSharedContent[locale];

  return (
    <Section tone={tone} spacing="md" bordered="bottom" data-testid="applied-security">
      <Container>
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
          <SectionHeading eyebrow={applied.eyebrow} title={applied.title} description={applied.description} />
          <div>
            <ul className="space-y-4">
              {applied.items.map((item) => (
                <li key={item} className="border-l-2 border-gold/50 pl-4 text-base leading-relaxed text-foreground">
                  {item}
                </li>
              ))}
            </ul>
            <p className="mt-6 text-sm leading-relaxed text-muted">{applied.backups}</p>
            {TEAM_USES_OWN_APPS ? (
              <p className="mt-3 text-sm leading-relaxed text-muted">{applied.ownApps}</p>
            ) : null}
          </div>
        </div>
      </Container>
    </Section>
  );
}
