import type { ReactNode } from "react";

import Link from "next/link";

import { logoutAdmin } from "@/app/admin/actions";
import { Container } from "@/components/ui/container";
import { recordPageView } from "@/lib/analytics/page-view";
import { adminRoutes } from "@/lib/auth/routes";
import { getOptionalAdminActor } from "@/lib/auth/require-admin";
import { siteConfig } from "@/lib/site";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const actor = await getOptionalAdminActor();
  if (actor) {
    await recordPageView(adminRoutes.root);
  }

  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <header className="border-b border-border-subtle bg-surface-elevated">
        <Container className="flex h-14 items-center justify-between gap-4">
          <Link href="/" className="font-heading text-sm font-semibold text-white">
            {siteConfig.name}
          </Link>
          {actor ? (
            <div className="flex items-center gap-3">
              <Link
                href={adminRoutes.dashboard}
                className="text-xs font-medium text-gold-muted transition-colors hover:text-gold"
              >
                Dashboard
              </Link>
              <Link
                href={adminRoutes.cms}
                className="text-xs font-medium text-gold-muted transition-colors hover:text-gold"
              >
                CMS
              </Link>
              <Link
                href={adminRoutes.analytics}
                className="text-xs font-medium text-gold-muted transition-colors hover:text-gold"
              >
                Analytics
              </Link>
              <Link
                href={adminRoutes.contacts}
                prefetch={false}
                className="text-xs font-medium text-gold-muted transition-colors hover:text-gold"
              >
                Contacts
              </Link>
              <Link
                href={adminRoutes.payments}
                className="text-xs font-medium text-gold-muted transition-colors hover:text-gold"
              >
                Paiements
              </Link>
              <Link
                href={adminRoutes.users}
                className="text-xs font-medium text-gold-muted transition-colors hover:text-gold"
              >
                Utilisateurs
              </Link>
              <Link
                href={adminRoutes.x200}
                className="text-xs font-medium text-gold-muted transition-colors hover:text-gold"
              >
                X200
              </Link>
              <Link
                href={adminRoutes.securityMfa}
                className="text-xs font-medium text-gold-muted transition-colors hover:text-gold"
              >
                Sécurité / MFA
              </Link>
              <Link
                href={adminRoutes.stepUp}
                prefetch={false}
                className="text-xs font-medium text-gold-muted transition-colors hover:text-gold"
              >
                Confirmer mon identité
              </Link>
              <form action={logoutAdmin}>
                <button
                  type="submit"
                  className="rounded-sm border border-border-subtle px-2.5 py-1 text-xs font-medium text-gold-muted transition-colors hover:border-gold/30 hover:text-gold"
                >
                  Déconnexion
                </button>
              </form>
            </div>
          ) : (
            <Link
              href={adminRoutes.login}
              className="rounded-sm border border-border-subtle px-2.5 py-1 text-xs font-medium text-gold-muted transition-colors hover:border-gold/30 hover:text-gold"
            >
              Admin
            </Link>
          )}
        </Container>
      </header>
      <main className="flex-1">{children}</main>
    </div>
  );
}
