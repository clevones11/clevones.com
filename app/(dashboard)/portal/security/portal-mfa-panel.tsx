"use client";

import { useState, type ComponentProps } from "react";

import { MfaCodeForm } from "@/components/auth/mfa-code-form";
import { MfaEnrollmentSteps } from "@/components/auth/mfa-enrollment-steps";

const section = "rounded-sm border border-border-subtle bg-surface-elevated p-5";

/**
 * The enrollment block keeps the state it was mounted with: the page is
 * re-rendered when MFA turns on, but the recovery codes must stay visible.
 */
export function PortalMfaPanel({
  mfaEnabled,
  start,
  confirm,
  regenerate,
  disable,
}: {
  mfaEnabled: boolean;
  start: ComponentProps<typeof MfaEnrollmentSteps>["start"];
  confirm: ComponentProps<typeof MfaEnrollmentSteps>["confirm"];
  regenerate: ComponentProps<typeof MfaCodeForm>["action"];
  disable: ComponentProps<typeof MfaCodeForm>["action"];
}) {
  const [enrolling] = useState(!mfaEnabled);
  return (
    <>
      {enrolling ? (
        <section className={section}>
          <h2 className="mb-4 text-sm font-semibold text-white">Activer la double authentification</h2>
          <MfaEnrollmentSteps start={start} confirm={confirm} askPassword />
        </section>
      ) : null}
      {mfaEnabled && !enrolling ? (
        <>
          <section className={section}>
            <h2 className="mb-4 text-sm font-semibold text-white">Nouveaux codes de récupération</h2>
            <MfaCodeForm action={regenerate} submitLabel="Régénérer les codes" id="regen-code" />
          </section>
          <section className={section}>
            <h2 className="mb-4 text-sm font-semibold text-white">Désactiver la MFA</h2>
            <MfaCodeForm action={disable} submitLabel="Désactiver la MFA" id="disable-code" askPassword />
          </section>
        </>
      ) : null}
      {!mfaEnabled && !enrolling ? (
        <p className="text-sm text-gray-muted">MFA désactivée. Rechargez la page pour la réactiver.</p>
      ) : null}
    </>
  );
}
