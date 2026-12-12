import { AppliedSecuritySection } from "@/components/sections/applied-security";
import { ExpertiseCardsSection } from "@/components/sections/expertise-cards";
import { FinalCtaSection } from "@/components/sections/final-cta";
import { HeroSection } from "@/components/sections/hero";
import { StructuralProblemSection } from "@/components/sections/structural-problem";
import { createHomeMetadata } from "@/lib/metadata";

export const metadata = createHomeMetadata();

/**
 * CEOS Home — entry (Sprint 001).
 * Hero (security promise) → three areas of expertise → what we apply ourselves → Challenge teaser → Contact CTA.
 */
export default function HomePage() {
  return (
    <>
      <HeroSection />
      <ExpertiseCardsSection />
      <AppliedSecuritySection tone="default" />
      <StructuralProblemSection />
      <FinalCtaSection />
    </>
  );
}
