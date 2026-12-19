"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { FormField, Input } from "@/components/ui/form-field";

export type PasswordChangeState = { error?: string; messages?: string[] };

export type PasswordChangeLabels = {
  current: string;
  next: string;
  confirm: string;
  rules: string;
  submit: string;
};

/** Current password, new password twice (T105). Shared by console, workspace and portal. */
export function PasswordChangeForm({
  action,
  labels,
}: {
  action: (state: PasswordChangeState, formData: FormData) => Promise<PasswordChangeState>;
  labels: PasswordChangeLabels;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="space-y-4">
      {state.error ? (
        <div className="text-sm text-danger" role="alert">
          <p>{state.error}</p>
          {state.messages && state.messages.length > 0 ? (
            <ul className="mt-1 list-disc pl-5">
              {state.messages.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      <FormField id="currentPassword" label={labels.current} required>
        <Input id="currentPassword" name="currentPassword" type="password" autoComplete="current-password" required />
      </FormField>
      <FormField id="newPassword" label={labels.next} required>
        <Input id="newPassword" name="newPassword" type="password" autoComplete="new-password" minLength={12} maxLength={128} required />
      </FormField>
      <FormField id="confirmPassword" label={labels.confirm} required>
        <Input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" minLength={12} maxLength={128} required />
      </FormField>
      <p className="text-xs text-muted">{labels.rules}</p>
      <Button type="submit" disabled={pending}>
        {labels.submit}
      </Button>
    </form>
  );
}
