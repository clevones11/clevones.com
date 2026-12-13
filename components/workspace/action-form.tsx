"use client";

import { startTransition, useActionState, type ReactNode } from "react";

import { cn } from "@/lib/utils";
import { ErrorText, TextLink } from "@/components/workspace/ui";
import type { Locale } from "@/lib/i18n/locales";
import type { WorkspaceActionState } from "@/lib/workspace/action-state";
import { getWorkspaceContent } from "@/lib/workspace/content";
import { workspaceRoutes } from "@/lib/workspace/routes";

/**
 * Form bound to a server action. Submitting through `onSubmit` keeps what was
 * typed when the server refuses: React resets `<form action>` fields.
 */
export function ActionForm({
  action,
  locale,
  children,
  className,
}: {
  action: (state: WorkspaceActionState, formData: FormData) => Promise<WorkspaceActionState>;
  locale: Locale;
  children: ReactNode;
  className?: string;
}) {
  const t = getWorkspaceContent(locale);
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
        startTransition(() => formAction(data));
      }}
    >
      <fieldset disabled={pending} className={cn("min-w-0 border-0 p-0", className)}>
        {children}
      </fieldset>
      <div aria-live="polite" className="mt-3 empty:hidden">
        <ErrorText>{state.error ? t.errors[state.error] : null}</ErrorText>
        {state.existingId ? (
          <TextLink href={`${workspaceRoutes.reports}/${state.existingId}`}>{t.form.openExisting}</TextLink>
        ) : null}
        {state.ok ? <p className="text-sm text-muted">{t.settings.saved}</p> : null}
      </div>
    </form>
  );
}
