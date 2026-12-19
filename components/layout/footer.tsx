"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { BrandLogo } from "@/components/layout/brand-logo";
import {
  CompanyContact,
  CompanyEntityLink,
} from "@/components/layout/company-contact";
import { Container } from "@/components/ui/container";
import { company, companyRegistrationLine } from "@/lib/constants/company";
import {
  getContent,
  getLocaleFromPath,
  getNavigation,
  resolvePagePath,
} from "@/lib/i18n";
import { breakUrl, mobileCtaPadding } from "@/lib/ui-classes";
import { cn } from "@/lib/utils";

type FooterProps = {
  /** Team workspace address; null while it is not active. */
  workspaceHref: string | null;
  reserveMobileCtaSpace?: boolean;
};

export function Footer({ workspaceHref, reserveMobileCtaSpace = false }: FooterProps) {
  const pathname = usePathname();
  const locale = getLocaleFromPath(pathname);
  const { shell, pages } = getContent(locale);
  const navigation = getNavigation(locale);
  const currentYear = new Date().getFullYear();

  return (
    <footer
      className={cn(
        "relative border-t border-border-subtle/50",
        reserveMobileCtaSpace && mobileCtaPadding,
      )}
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold/20 to-transparent"
        aria-hidden
      />
      <Container className="py-10 sm:py-14 lg:py-20">
        <div className="grid gap-8 sm:grid-cols-2 sm:gap-10 lg:grid-cols-12 lg:gap-8">
          <div className="min-w-0 lg:col-span-3">
            <BrandLogo
              variant="footer"
              href={resolvePagePath("home", locale) ?? "/"}
            />
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-pretty text-gray-muted">
              {shell.description}
            </p>
          </div>

          <div className="min-w-0 lg:col-span-2">
            <p className="text-xs font-semibold tracking-[0.15em] text-foreground uppercase">
              {shell.footerNavigation}
            </p>
            <ul className="mt-4 space-y-2.5">
              {navigation.main.flatMap((item) => item.children ?? [item]).map((item) => (
                <li key={item.pageKey ?? item.href}>
                  <Link
                    href={item.href}
                    className="inline-flex min-h-9 items-center text-sm text-gray-muted transition-colors hover:text-foreground focus-visible:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="min-w-0 lg:col-span-3">
            <p className="text-xs font-semibold tracking-[0.15em] text-foreground uppercase">
              {shell.footerEcosystem}
            </p>
            <ul className="mt-4 space-y-2.5">
              {pages.ecosystem.modules.entities
                .filter((item) => !item.central && !item.hidden)
                .map((item) => (
                <li key={item.name}>
                  <CompanyEntityLink
                    href={item.href}
                    name={item.name}
                    internal={item.internal}
                    className={`${item.href ? "group " : ""}inline-flex max-w-full flex-col text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/40`}
                  >
                    <span className="text-gray-muted transition-colors group-hover:text-foreground">
                      {item.name}
                      {item.operational ? (
                        <span className="ml-1.5 text-[10px] font-semibold tracking-wide text-gold-muted uppercase">
                          ({shell.operationalBadge})
                        </span>
                      ) : null}
                      {item.comingSoon ? (
                        <span className="ml-1.5 text-[10px] font-semibold tracking-wide text-navy-muted uppercase">
                          ({shell.comingSoonBadge})
                        </span>
                      ) : null}
                    </span>
                    <span className="text-xs text-navy-muted transition-colors group-hover:text-gold-muted">
                      {item.role}
                    </span>
                    {item.domain ? (
                      <span
                        className={`text-xs text-navy-muted/80 transition-colors group-hover:text-gold-muted/80 ${breakUrl}`}
                      >
                        {item.domain}
                      </span>
                    ) : null}
                  </CompanyEntityLink>
                </li>
              ))}
            </ul>
          </div>

          <div className="min-w-0 lg:col-span-2">
            <p className="text-xs font-semibold tracking-[0.15em] text-foreground uppercase">
              {shell.footerAccess}
            </p>
            {navigation.access.length > 0 ? (
              <ul className="mt-4 space-y-2.5">
                {navigation.access.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="inline-flex min-h-9 items-center text-sm text-gray-muted transition-colors hover:text-foreground focus-visible:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-gray-muted">
                {shell.accessComingSoon}
              </p>
            )}
            {navigation.secondary.length > 0 ? (
              <div className="mt-8">
                <p className="text-xs font-semibold tracking-[0.15em] text-foreground uppercase">
                  {shell.footerSecondary}
                </p>
                <ul className="mt-4 space-y-2.5">
                  {navigation.secondary.map((item) => (
                    <li key={item.pageKey ?? item.href}>
                      <Link
                        href={item.href}
                        className="inline-flex min-h-9 items-center text-sm text-gray-muted transition-colors hover:text-foreground focus-visible:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
                      >
                        {item.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>

          <div className="min-w-0 lg:col-span-2">
            <p className="text-xs font-semibold tracking-[0.15em] text-foreground uppercase">
              {shell.footerContact}
            </p>
            <CompanyContact
              location={shell.footerLocation}
              addressLines={shell.addressLines}
              phoneLabel={shell.phoneLabel}
              emailLabel={shell.emailLabel}
              className="mt-4"
            />
          </div>
        </div>

        <div className="mt-10 rounded-sm border border-border-subtle/40 bg-foreground/[0.02] px-4 py-4 sm:mt-12 sm:px-5">
          <p className="text-sm leading-relaxed text-pretty text-gray-muted">
            {shell.legalDisclaimer}
          </p>
        </div>

        <div className="mt-6 flex flex-col gap-4 border-t border-border-subtle/40 pt-6 text-sm text-gray-muted sm:mt-8 sm:flex-row sm:items-center sm:justify-between sm:pt-8">
          <div className="space-y-1">
            <p className="text-pretty" data-testid="footer-registration">
              {companyRegistrationLine}
            </p>
            <p className="text-pretty text-xs">
              © {currentYear} {company.legalName}. {shell.allRightsReserved}
            </p>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            {navigation.legal.map((item) => (
              <Link
                key={item.pageKey ?? item.href}
                href={item.href}
                className="inline-flex min-h-9 items-center transition-colors hover:text-foreground focus-visible:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
              >
                {item.label}
              </Link>
            ))}
            {workspaceHref ? (
              // Plain link: the workspace may live on another host.
              <a
                href={workspaceHref}
                rel="nofollow"
                className="inline-flex min-h-9 items-center transition-colors hover:text-foreground focus-visible:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
              >
                {shell.teamWorkspace}
              </a>
            ) : null}
          </div>
        </div>
      </Container>
    </footer>
  );
}
