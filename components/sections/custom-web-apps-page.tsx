import { ServiceJsonLd } from "@/components/seo/service-json-ld";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { CtaButtonGroup } from "@/components/ui/cta-button-group";
import { FeatureCard, FeatureCardGrid } from "@/components/ui/feature-card";
import { PageHero } from "@/components/ui/page-hero";
import { ProseSection } from "@/components/ui/prose-section";
import { Section } from "@/components/ui/section";
import { SectionHeading } from "@/components/ui/section-heading";
import { WhatsAppDiagnosticButton } from "@/components/ui/whatsapp-diagnostic-button";
import { getPathForPage } from "@/lib/i18n";
import { getLocaleContent } from "@/lib/i18n/get-locale-content";
import { buttonFullMobile } from "@/lib/ui-classes";

/** Applications web sur mesure — main offer page (FR/EN). */
export async function CustomWebAppsPageContent() {
  const { locale, pages } = await getLocaleContent();
  const page = pages.customWebApps;
  const path = getPathForPage("customWebApps", locale) ?? "/";

  return (
    <>
      <ServiceJsonLd
        name={page.service.name}
        serviceType={page.service.serviceType}
        description={page.meta.description}
        audience={page.service.audience}
        path={path}
        locale={locale}
      />

      <PageHero
        eyebrow={page.hero.eyebrow}
        title={page.hero.title}
        subtitle={page.hero.subtitle}
        tagline={page.hero.tagline}
        footer={
          <CtaButtonGroup className="mt-8 sm:mt-10">
            <WhatsAppDiagnosticButton
              locale={locale}
              label={page.hero.whatsappCta}
              variant="secondary"
              size="lg"
            />
            <ButtonLink
              href={page.hero.quoteHref}
              variant="outline"
              size="lg"
              className={`border-border text-foreground hover:bg-navy-hover ${buttonFullMobile}`}
            >
              {page.hero.quoteCta}
            </ButtonLink>
          </CtaButtonGroup>
        }
      />

      <ProseSection
        eyebrow={page.problem.eyebrow}
        title={page.problem.title}
        paragraphs={page.problem.paragraphs}
        tone="elevated"
        bordered="bottom"
      />

      <Section tone="default" spacing="md" bordered="bottom">
        <Container>
          <SectionHeading eyebrow={page.examples.eyebrow} title={page.examples.title} />
          <FeatureCardGrid className="mt-10 sm:mt-12">
            {page.examples.items.map((item) => (
              <FeatureCard key={item.title} title={item.title} description={item.description} />
            ))}
          </FeatureCardGrid>
        </Container>
      </Section>

      <Section tone="elevated" spacing="md" bordered="bottom">
        <Container>
          <SectionHeading eyebrow={page.process.eyebrow} title={page.process.title} />
          <ol className="mt-10 grid gap-5 sm:mt-12 sm:grid-cols-2 sm:gap-6 lg:grid-cols-4">
            {page.process.steps.map((step, index) => (
              <li key={step.title} className="flex">
                <FeatureCard
                  className="w-full"
                  title={`${String(index + 1).padStart(2, "0")} — ${step.title}`}
                  description={step.description}
                />
              </li>
            ))}
          </ol>
        </Container>
      </Section>

      <Section tone="default" spacing="md" bordered="bottom">
        <Container>
          <SectionHeading eyebrow={page.strengths.eyebrow} title={page.strengths.title} />
          <FeatureCardGrid className="mt-10 sm:mt-12">
            {page.strengths.items.map((item) => (
              <FeatureCard key={item.title} title={item.title} description={item.description} />
            ))}
          </FeatureCardGrid>
          <p className="mt-8 max-w-3xl border-l-2 border-gold/40 pl-4 text-sm font-medium leading-relaxed text-foreground">
            {page.strengths.security}
          </p>
        </Container>
      </Section>

      <Section tone="elevated" spacing="md">
        <Container>
          <div className="mx-auto max-w-3xl text-center">
            <SectionHeading
              eyebrow={page.hero.eyebrow}
              title={page.cta.title}
              description={page.cta.description}
              align="center"
            />
            <CtaButtonGroup align="center" className="mx-auto mt-8 sm:mt-10">
              <WhatsAppDiagnosticButton locale={locale} label={page.cta.whatsappCta} size="lg" />
              <ButtonLink
                href={page.cta.quoteHref}
                variant="outline"
                size="lg"
                className={buttonFullMobile}
              >
                {page.cta.quoteCta}
              </ButtonLink>
            </CtaButtonGroup>
          </div>
        </Container>
      </Section>
    </>
  );
}
