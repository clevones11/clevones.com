import { AppliedSecuritySection } from "@/components/sections/applied-security";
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
import { teamExperienceStatement } from "@/lib/constants/company";
import { getPathForPage } from "@/lib/i18n";
import {
  expertiseSharedContent,
  expertiseStrengths,
  type ExpertiseKey,
  type ExpertisePageContent,
} from "@/lib/i18n/content/pages";
import { getLocaleContent } from "@/lib/i18n/get-locale-content";
import { buttonFullMobile, proseLink } from "@/lib/ui-classes";
import { cn } from "@/lib/utils";

const fourColumns = "mt-10 sm:mt-12 lg:mt-12 lg:grid-cols-4";

/** One page template for the three areas of expertise (FR/EN). */
export async function ExpertisePageSections({ expertise }: { expertise: ExpertiseKey }) {
  const { locale, pages } = await getLocaleContent();
  const page: ExpertisePageContent = pages[expertise];
  const shared = expertiseSharedContent[locale];
  const experience = teamExperienceStatement(locale);
  const quoteHref = `${getPathForPage("contact", locale)}?intent=product&offer=${page.offer}`;

  return (
    <>
      <ServiceJsonLd
        name={page.service.name}
        serviceType={page.service.serviceType}
        description={page.meta.description}
        audience={page.service.audience}
        path={getPathForPage(expertise, locale) ?? "/"}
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
              topic={expertise}
              label={shared.whatsappCta}
              variant="secondary"
              size="lg"
            />
            <ButtonLink
              href={quoteHref}
              variant="outline"
              size="lg"
              className={cn("border-border text-foreground hover:bg-navy-hover", buttonFullMobile)}
            >
              {shared.quoteCta}
            </ButtonLink>
          </CtaButtonGroup>
        }
      />

      <Section tone="elevated" spacing="md" bordered="bottom">
        <Container>
          <SectionHeading eyebrow={page.audience.eyebrow} title={page.audience.title} />
          <FeatureCardGrid className={fourColumns}>
            {page.audience.items.map((item) => (
              <FeatureCard key={item.title} title={item.title} description={item.description} />
            ))}
          </FeatureCardGrid>
        </Container>
      </Section>

      {page.whyNow ? (
        <ProseSection
          eyebrow={page.whyNow.eyebrow}
          title={page.whyNow.title}
          paragraphs={page.whyNow.paragraphs}
          tone="default"
        >
          <div className="mt-8 border-t border-border-subtle/60 pt-5 text-sm text-muted">
            <p className="font-semibold text-foreground">{page.whyNow.sourcesLabel}</p>
            <ul className="mt-3 space-y-2" data-testid="sources">
              {page.whyNow.sources.map((source) => (
                <li key={source.href}>
                  <a href={source.href} target="_blank" rel="noopener noreferrer" className={proseLink}>
                    {source.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </ProseSection>
      ) : null}

      <Section tone={page.whyNow ? "elevated" : "default"} spacing="md" bordered="bottom">
        <Container>
          <SectionHeading eyebrow={page.services.eyebrow} title={page.services.title} />
          <FeatureCardGrid className={page.services.items.length === 4 ? fourColumns : "mt-10 sm:mt-12"}>
            {page.services.items.map((item) => (
              <FeatureCard key={item.title} title={item.title} description={item.description} />
            ))}
          </FeatureCardGrid>
        </Container>
      </Section>

      <Section tone={page.whyNow ? "default" : "elevated"} spacing="md" bordered="bottom">
        <Container>
          <SectionHeading eyebrow={page.examples.eyebrow} title={page.examples.title} />
          <FeatureCardGrid className={page.examples.items.length === 4 ? fourColumns : "mt-10 sm:mt-12"}>
            {page.examples.items.map((item) => (
              <FeatureCard key={item.title} title={item.title} description={item.description} />
            ))}
          </FeatureCardGrid>
        </Container>
      </Section>

      <Section tone={page.whyNow ? "elevated" : "default"} spacing="md" bordered="bottom">
        <Container>
          <SectionHeading eyebrow={shared.process.eyebrow} title={shared.process.title} />
          <ol className="mt-10 grid gap-5 sm:mt-12 sm:grid-cols-2 sm:gap-6 lg:grid-cols-4">
            {shared.process.steps.map((step, index) => (
              <li key={step.title} className="flex">
                <FeatureCard
                  className="w-full"
                  title={`${index + 1}. ${step.title}`}
                  description={step.description}
                />
              </li>
            ))}
          </ol>
        </Container>
      </Section>

      <Section tone={page.whyNow ? "default" : "elevated"} spacing="md" bordered="bottom">
        <Container>
          <SectionHeading eyebrow={shared.strengths.eyebrow} title={shared.strengths.title} />
          <FeatureCardGrid className={fourColumns}>
            {expertiseStrengths[locale].map((item) => (
              <FeatureCard key={item.title} title={item.title} description={item.description} />
            ))}
          </FeatureCardGrid>
          {experience ? (
            <p className="mt-8 text-sm font-medium text-foreground" data-testid="team-experience">
              {experience}
            </p>
          ) : null}
        </Container>
      </Section>

      <AppliedSecuritySection tone={page.whyNow ? "elevated" : "default"} />

      <Section tone={page.whyNow ? "default" : "elevated"} spacing="md">
        <Container>
          <div className="mx-auto max-w-3xl text-center">
            <SectionHeading title={page.cta.title} description={page.cta.description} align="center" />
            <CtaButtonGroup align="center" className="mx-auto mt-8 sm:mt-10">
              <WhatsAppDiagnosticButton locale={locale} topic={expertise} label={shared.whatsappCta} size="lg" />
              <ButtonLink href={quoteHref} variant="outline" size="lg" className={buttonFullMobile}>
                {shared.quoteCta}
              </ButtonLink>
            </CtaButtonGroup>
          </div>
        </Container>
      </Section>
    </>
  );
}
