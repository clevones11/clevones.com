import { createPageMetadata } from "@/lib/metadata";

import { signOutEverywhere } from "@/app/admin/security/mfa/actions";
import { requireAdmin } from "@/lib/auth/require-admin";
import MfaSettingsPanel from "@/app/admin/security/mfa/mfa-settings-panel";

export const metadata = createPageMetadata({
  title: "Sécurité MFA",
  description: "Gestion de l'authentification multifacteur administrateur.",
  path: "/admin/security/mfa",
  robots: { index: false, follow: false },
});

export default async function AdminMfaSecurityPage() {
  const actor = await requireAdmin();

  return (
    <div className="flex w-full flex-col gap-6 px-4 py-10 sm:px-6 lg:px-8">
      <div>
        <h1 className="font-heading text-2xl font-semibold text-white">
          Sécurité / MFA
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-pretty text-gray-muted">
          Double authentification obligatoire de la console.
        </p>
      </div>

      <form action={signOutEverywhere}>
        <button
          type="submit"
          className="rounded-sm border border-gold/40 px-3 py-2 text-xs text-gold"
        >
          Se déconnecter de tous les appareils
        </button>
      </form>

      <MfaSettingsPanel
        isSuperAdmin={actor.role === "SUPER_ADMIN"}
      />
    </div>
  );
}
