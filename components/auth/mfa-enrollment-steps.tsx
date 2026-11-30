"use client";

import Link from "next/link";
import { useActionState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { FormField, Input } from "@/components/ui/form-field";

export type EnrollmentState = {
  error?: string;
  manualKey?: string;
  qrDataUrl?: string | null;
  recoveryCodes?: string[];
  continueHref?: string;
};

type EnrollmentAction = (state: EnrollmentState, formData: FormData) => Promise<EnrollmentState>;

/** Recovery codes: shown once, straight from the server action result. */
export function RecoveryCodes({ codes, children }: { codes: string[]; children?: ReactNode }) {
  return (
    <section aria-label="Codes de récupération">
      <h2 className="text-sm font-semibold text-white">Codes de récupération</h2>
      <p className="mt-2 text-sm text-gray-muted">
        Conservez ces codes maintenant : ils ne seront plus affichés.
      </p>
      <ul className="mt-4 grid gap-2 font-mono text-sm text-white sm:grid-cols-2">
        {codes.map((code) => (
          <li key={code} className="rounded-sm border border-border-subtle bg-surface px-3 py-2">
            {code}
          </li>
        ))}
      </ul>
      {children}
    </section>
  );
}

/** Start (optional password) → QR + first TOTP code → recovery codes. */
export function MfaEnrollmentSteps({
  start,
  confirm,
  askPassword = false,
}: {
  start: EnrollmentAction;
  confirm: EnrollmentAction;
  askPassword?: boolean;
}) {
  const [startState, startAction, starting] = useActionState(start, {});
  const [confirmState, confirmAction, confirming] = useActionState(confirm, {});

  if (confirmState.recoveryCodes) {
    return (
      <RecoveryCodes codes={confirmState.recoveryCodes}>
        {confirmState.continueHref ? (
          <Link
            href={confirmState.continueHref}
            prefetch={false}
            className="mt-6 inline-block text-sm text-gold-muted underline underline-offset-2"
          >
            J&apos;ai enregistré mes codes, continuer
          </Link>
        ) : null}
      </RecoveryCodes>
    );
  }

  const error = confirmState.error ?? startState.error;
  return (
    <div className="space-y-5">
      {error ? (
        <p className="text-sm text-red-400" role="alert">
          {error}
        </p>
      ) : null}
      {startState.manualKey ? (
        <>
          {startState.qrDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={startState.qrDataUrl}
              alt="QR code de configuration MFA"
              className="h-44 w-44 rounded-sm bg-white p-2"
            />
          ) : null}
          <p className="text-xs font-medium uppercase tracking-wide text-gold-muted">Clé manuelle</p>
          <p data-testid="mfa-manual-key" className="break-all font-mono text-sm text-white">
            {startState.manualKey}
          </p>
          <form action={confirmAction} className="space-y-4">
            <FormField id="code" label="Code à 6 chiffres" required>
              <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" required />
            </FormField>
            <Button type="submit" disabled={confirming}>
              Activer la MFA
            </Button>
          </form>
        </>
      ) : (
        <form action={startAction} className="space-y-4">
          {askPassword ? (
            <FormField id="password" label="Mot de passe" required>
              <Input id="password" name="password" type="password" autoComplete="current-password" required />
            </FormField>
          ) : null}
          <Button type="submit" disabled={starting}>
            Configurer la MFA
          </Button>
        </form>
      )}
    </div>
  );
}
