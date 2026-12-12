import { type ComponentPropsWithoutRef } from "react";

import { ButtonLink } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Container } from "@/components/ui/container";
import { Section } from "@/components/ui/section";
import { SectionHeading } from "@/components/ui/section-heading";
import { WhatsAppDiagnosticButton } from "@/components/ui/whatsapp-diagnostic-button";
import { getPathForPage } from "@/lib/i18n";
import { expertiseKeys, expertiseSharedContent } from "@/lib/i18n/content/pages";
import { getLocaleContent } from "@/lib/i18n/get-locale-content";
import { cardAccentLine } from "@/lib/ui-classes";

/** The three areas of expertise as equal cards — home and Solutions pages. */
export async function ExpertiseCardsSection({
  tone = "elevated",
}: {
  tone?: ComponentPropsWithoutRef<typeof Section>["tone"];
}) {
  const { locale, pages } = await getLocaleContent();
  const heading = pages.home.expertises;
  const shared = expertiseSharedContent[locale];

  return (
    <Section id="expertises" tone={tone} spacing="md" bordered="bottom" className="scroll-mt-20">
      <Container>
        <SectionHeading eyebrow={heading.eyebrow} title={heading.title} description={heading.description} />
        <ul className="mt-10 grid gap-5 sm:mt-12 sm:gap-6 lg:grid-cols-3">
          {expertiseKeys.map((key) => {
            const { card } = pages[key];
            return (
              <li key={key} className="flex">
                <Card
                  variant="elevated"
                  padding="md"
                  className="flex w-full flex-col"
                  data-testid={`expertise-${key}`}
                >
                  <div className={cardAccentLine} aria-hidden />
                  <CardTitle>{card.title}</CardTitle>
                  <p className="mt-2 text-sm font-medium text-gold-muted">
                    {shared.audienceLabel} {card.audience}
                  </p>
                  <CardDescription className="mt-4">{card.description}</CardDescription>
                  <div className="mt-auto flex flex-col gap-3 pt-6">
                    <WhatsAppDiagnosticButton
                      locale={locale}
                      topic={key}
                      label={shared.whatsappCta}
                      className="sm:w-full"
                    />
                    <ButtonLink href={getPathForPage(key, locale) ?? "/"} variant="outline">
                      {card.cta}
                    </ButtonLink>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      </Container>
    </Section>
  );
}
