import { disableMfa, regenerateRecoveryCodes } from "@/app/admin/security/mfa/actions";
import { MfaCodeForm } from "@/components/auth/mfa-code-form";

const section = "rounded-sm border border-border-subtle bg-surface-elevated p-5";

export default function MfaSettingsPanel({ isSuperAdmin }: { isSuperAdmin: boolean }) {
  return (
    <div className="space-y-6">
      <section className={section}>
        <h2 className="text-sm font-semibold text-white">MFA active</h2>
        <p className="mt-2 text-sm text-gray-muted">
          La double authentification est obligatoire pour la console.
        </p>
      </section>
      <section className={section}>
        <h2 className="mb-4 text-sm font-semibold text-white">Nouveaux codes de récupération</h2>
        <MfaCodeForm action={regenerateRecoveryCodes} submitLabel="Régénérer les codes" id="regen-code" />
      </section>
      {isSuperAdmin ? (
        <section className={section}>
          <h2 className="text-sm font-semibold text-white">Désactiver la MFA</h2>
          <p className="mt-2 mb-4 text-sm text-gray-muted">
            La console sera fermée jusqu&apos;à un nouvel enrôlement.
          </p>
          <MfaCodeForm action={disableMfa} submitLabel="Désactiver la MFA" id="disable-code" askPassword />
        </section>
      ) : (
        <section className={section}>
          <p className="text-sm text-gray-muted">
            La désactivation est réservée au super-administrateur, sur son propre compte.
          </p>
        </section>
      )}
    </div>
  );
}
