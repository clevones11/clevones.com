"use client";

import { useActionState } from "react";

import { RecoveryCodes } from "@/components/auth/mfa-enrollment-steps";
import { Button } from "@/components/ui/button";
import { FormField, Input } from "@/components/ui/form-field";

export type MfaCodeState = { error?: string; recoveryCodes?: string[] };

/** One code field (TOTP or recovery), optional password and hidden target. */
export function MfaCodeForm({
  action,
  submitLabel,
  next,
  askPassword = false,
  id = "code",
}: {
  action: (state: MfaCodeState, formData: FormData) => Promise<MfaCodeState>;
  submitLabel: string;
  next?: string;
  askPassword?: boolean;
  id?: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  if (state.recoveryCodes) {
    return <RecoveryCodes codes={state.recoveryCodes} />;
  }
  return (
    <form action={formAction} className="space-y-4">
      {state.error ? (
        <p className="text-sm text-red-400" role="alert">
          {state.error}
        </p>
      ) : null}
      {next ? <input type="hidden" name="next" value={next} /> : null}
      {askPassword ? (
        <FormField id={`${id}-password`} label="Mot de passe" required>
          <Input id={`${id}-password`} name="password" type="password" autoComplete="current-password" required />
        </FormField>
      ) : null}
      <FormField id={id} label="Code" required>
        <Input id={id} name="code" autoComplete="one-time-code" required />
      </FormField>
      <Button type="submit" disabled={pending}>
        {submitLabel}
      </Button>
    </form>
  );
}
