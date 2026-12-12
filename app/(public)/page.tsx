import { FeaturedOfferHomeSection } from "@/components/sections/featured-offer";
import { FinalCtaSection } from "@/components/sections/final-cta";
import { HeroSection } from "@/components/sections/hero";
import { StructuralProblemSection } from "@/components/sections/structural-problem";
import { createHomeMetadata } from "@/lib/metadata";

export const metadata = createHomeMetadata();

/**
 * CEOS Home — entry (Sprint 001).
 * Hero (CLEVONE SARL) → main offer (custom web applications) → Challenge teaser → Contact CTA.
 */
export default function HomePage() {
  return (
    <>
      <HeroSection />
      <FeaturedOfferHomeSection />
      <StructuralProblemSection />
      <FinalCtaSection />
    </>
  );
}
