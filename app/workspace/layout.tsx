import Image from "next/image";
import Link from "next/link";

import { signOutStaff } from "@/app/workspace/actions";
import { LanguageSwitch } from "@/components/workspace/language-switch";
import { WorkspaceNav } from "@/components/workspace/nav";
import { getWorkspacePage, workspaceMetadata } from "@/lib/workspace/page";
import { can } from "@/lib/workspace/roles";
import { workspaceRoutes } from "@/lib/workspace/routes";
import { getOptionalStaffActor, getStaffActorAwaitingPasswordChange } from "@/lib/workspace/session";

export const metadata = workspaceMetadata;

export default async function WorkspaceLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [{ locale, t }, actor] = await Promise.all([getWorkspacePage(), getOptionalStaffActor()]);
  // Password still to change (T105): sign-out only, no navigation.
  const signedIn = actor ?? (await getStaffActorAwaitingPasswordChange());
  const items = [
    { href: workspaceRoutes.home, label: t.nav.home },
    { href: workspaceRoutes.reports, label: t.nav.reports },
    ...(actor && can(actor, "dashboard.read") ? [{ href: workspaceRoutes.dashboard, label: t.nav.dashboard }] : []),
    ...(actor && can(actor, "settings.manage") ? [{ href: workspaceRoutes.settings, label: t.nav.settings }] : []),
  ];
  return (
    <div className="site-light flex min-h-screen flex-col bg-surface-muted text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:bg-gold focus:px-4 focus:py-2 focus:text-sm"
      >
        {t.skip}
      </a>
      <header className="border-b border-border-subtle bg-surface">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-2 sm:px-6">
          <Link href={workspaceRoutes.home} prefetch={false} className="inline-flex min-h-11 items-center gap-2.5">
            <Image
              src="/brand/official/clevone-sarl-symbol.png"
              alt="CLEVONE SARL"
              width={978}
              height={978}
              sizes="36px"
              priority
              className="h-9 w-9"
            />
            <span className="font-heading text-base font-semibold">{t.name}</span>
          </Link>
          <div className="flex items-center gap-4">
            <LanguageSwitch locale={locale} />
            {signedIn ? (
              <form action={signOutStaff}>
                <button
                  type="submit"
                  className="inline-flex min-h-11 items-center text-sm text-muted underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
                >
                  {t.signOut}
                </button>
              </form>
            ) : null}
          </div>
        </div>
        {actor ? <WorkspaceNav items={items} label={t.nav.label} /> : null}
      </header>
      <main id="main-content" className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {children}
      </main>
    </div>
  );
}
