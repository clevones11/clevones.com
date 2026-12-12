"use client";

import Link from "next/link";
import { useActionState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { FormField, Input } from "@/components/ui/form-field";
import { getWorkspaceContent } from "@/lib/workspace/content";

export type EnrollmentState = {
  error?: string;
  manualKey?: string;
  qrDataUrl?: string | null;
  recoveryCodes?: string[];
  continueHref?: string;
};

export type MfaLabels = {
  code: string;
  password: string;
  start: string;
  qrAlt: string;
  manualKey: string;
  sixDigits: string;
  activate: string;
  recoveryTitle: string;
  recoveryNote: string;
  recoveryContinue: string;
};

/** French by default (console and portal); the workspace passes its own. */
export const defaultMfaLabels: MfaLabels = getWorkspaceContent("fr").mfa;

type EnrollmentAction = (state: EnrollmentState, formData: FormData) => Promise<EnrollmentState>;

/** Recovery codes: shown once, straight from the server action result. */
export function RecoveryCodes({
  codes,
  labels = defaultMfaLabels,
  children,
}: {
  codes: string[];
  labels?: MfaLabels;
  children?: ReactNode;
}) {
  return (
    <section aria-label={labels.recoveryTitle}>
      <h2 className="text-sm font-semibold text-foreground">{labels.recoveryTitle}</h2>
      <p className="mt-2 text-sm text-gray-muted">
        {labels.recoveryNote}
      </p>
      <ul className="mt-4 grid gap-2 font-mono text-sm text-foreground sm:grid-cols-2">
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
  labels = defaultMfaLabels,
}: {
  start: EnrollmentAction;
  confirm: EnrollmentAction;
  askPassword?: boolean;
  labels?: MfaLabels;
}) {
  const [startState, startAction, starting] = useActionState(start, {});
  const [confirmState, confirmAction, confirming] = useActionState(confirm, {});

  if (confirmState.recoveryCodes) {
    return (
      <RecoveryCodes codes={confirmState.recoveryCodes} labels={labels}>
        {confirmState.continueHref ? (
          <Link
            href={confirmState.continueHref}
            prefetch={false}
            className="mt-6 inline-block text-sm text-gold-muted underline underline-offset-2"
          >
            {labels.recoveryContinue}
          </Link>
        ) : null}
      </RecoveryCodes>
    );
  }

  const error = confirmState.error ?? startState.error;
  return (
    <div className="space-y-5">
      {error ? (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}
      {startState.manualKey ? (
        <>
          {startState.qrDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={startState.qrDataUrl}
              alt={labels.qrAlt}
              className="h-44 w-44 rounded-sm bg-white p-2"
            />
          ) : null}
          <p className="text-xs font-medium uppercase tracking-wide text-gold-muted">{labels.manualKey}</p>
          <p data-testid="mfa-manual-key" className="break-all font-mono text-sm text-foreground">
            {startState.manualKey}
          </p>
          <form action={confirmAction} className="space-y-4">
            <FormField id="code" label={labels.sixDigits} required>
              <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" required />
            </FormField>
            <Button type="submit" disabled={confirming}>
              {labels.activate}
            </Button>
          </form>
        </>
      ) : (
        <form action={startAction} className="space-y-4">
          {askPassword ? (
            <FormField id="password" label={labels.password} required>
              <Input id="password" name="password" type="password" autoComplete="current-password" required />
            </FormField>
          ) : null}
          <Button type="submit" disabled={starting}>
            {labels.start}
          </Button>
        </form>
      )}
    </div>
  );
}
