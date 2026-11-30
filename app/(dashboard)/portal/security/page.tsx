import Link from "next/link";

import {
  confirmPortalEnrollment,
  disablePortalMfa,
  regeneratePortalRecoveryCodes,
  signOutPortalEverywhere,
  startPortalEnrollment,
} from "@/app/(dashboard)/portal/security/actions";
import { PortalMfaPanel } from "@/app/(dashboard)/portal/security/portal-mfa-panel";
import { requirePortalActor } from "@/lib/auth/require-portal";
import { adminRoutes, platformRoutes } from "@/lib/auth/routes";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata({
  title: "Sécurité du compte",
  description: "Double authentification du portail client.",
  path: "/portal/security",
  robots: { index: false, follow: false },
});

export default async function PortalSecurityPage() {
  const actor = await requirePortalActor();
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 py-10 sm:px-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold text-white">Sécurité du compte</h1>
        <p className="mt-2 text-sm text-gray-muted">
          <Link href={platformRoutes.portal} className="text-gold-muted hover:text-gold">
            Retour au portail
          </Link>
        </p>
      </div>
      <form action={signOutPortalEverywhere}>
        <button
          type="submit"
          className="rounded-sm border border-gold/40 px-3 py-2 text-xs text-gold"
        >
          Se déconnecter de tous les appareils
        </button>
      </form>
      {actor.role === "USER" ? (
        <PortalMfaPanel
          mfaEnabled={Boolean(actor.mfaEnabled)}
          start={startPortalEnrollment}
          confirm={confirmPortalEnrollment}
          regenerate={regeneratePortalRecoveryCodes}
          disable={disablePortalMfa}
        />
      ) : (
        <p className="text-sm text-gray-muted">
          Votre MFA se gère dans la{" "}
          <Link href={adminRoutes.securityMfa} className="text-gold-muted underline">
            console
          </Link>
          .
        </p>
      )}
    </div>
  );
}
