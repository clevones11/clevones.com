import { ButtonLink } from "@/components/ui/button";
import { Card, CardDescription } from "@/components/ui/card";
import { Container } from "@/components/ui/container";
import { Section } from "@/components/ui/section";
import { SectionHeading } from "@/components/ui/section-heading";
import { WhatsAppDiagnosticButton } from "@/components/ui/whatsapp-diagnostic-button";
import { getLocaleContent } from "@/lib/i18n/get-locale-content";
import { buttonFullMobile, cardAccentLine } from "@/lib/ui-classes";

/**
 * Home — main offer: custom web applications, with the free WhatsApp
 * diagnostic as primary call to action. CLEVONE DMS stays on the Solutions
 * page and its own page.
 */
export async function FeaturedOfferHomeSection() {
  const { locale, pages } = await getLocaleContent();
  const content = pages.home.featuredOffer;

  return (
    <Section tone="elevated" spacing="md" bordered="bottom">
      <Container>
        <SectionHeading
          eyebrow={content.eyebrow}
          title={content.name}
          description={content.headline}
        />
        <Card
          variant="elevated"
          padding="md"
          className="mt-10 border-gold/20 sm:mt-12"
          data-testid="home-featured-offer"
        >
          <div className={cardAccentLine} aria-hidden />
          <CardDescription className="max-w-3xl text-base">
            {content.description}
          </CardDescription>
          <p className="mt-8 text-xs font-semibold tracking-[0.15em] text-foreground uppercase">
            {content.examplesLabel}
          </p>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {content.examples.map((example) => (
              <li
                key={example}
                className="border-l border-gold/30 pl-3 text-sm text-muted"
              >
                {example}
              </li>
            ))}
          </ul>
          <ul className="mt-6 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:gap-x-6">
            {content.highlights.map((highlight) => (
              <li key={highlight} className="text-sm font-medium text-foreground">
                {highlight}
              </li>
            ))}
          </ul>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <WhatsAppDiagnosticButton locale={locale} label={content.whatsappCta} />
            <ButtonLink
              href={content.href}
              variant="secondary"
              className={buttonFullMobile}
            >
              {content.cta}
            </ButtonLink>
          </div>
        </Card>
      </Container>
    </Section>
  );
}
