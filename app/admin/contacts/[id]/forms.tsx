"use client";

import { useActionState } from "react";

import {
  changeContactStatus,
  deleteContact,
  type ContactActionState,
} from "@/app/admin/contacts/actions";
import { Button } from "@/components/ui/button";
import { contactStatuses, contactStatusLabels, type ContactStatus } from "@/lib/contact/labels";

const initial: ContactActionState = {};

function Feedback({ state }: { state: ContactActionState }) {
  if (state.error) {
    return (
      <p className="text-sm text-red-400" role="alert">
        {state.error}
      </p>
    );
  }
  return state.message ? <p className="text-sm text-gold-muted">{state.message}</p> : null;
}

export function StatusForm({ id, status }: { id: string; status: ContactStatus }) {
  const [state, action, pending] = useActionState(changeContactStatus, initial);
  return (
    <form action={action} className="space-y-3">
      <Feedback state={state} />
      <input type="hidden" name="id" value={id} />
      <select
        key={status}
        name="status"
        aria-label="Nouveau statut"
        defaultValue={status}
        className="rounded-sm border border-border-subtle bg-surface px-3 py-2 text-sm text-white"
      >
        {contactStatuses.map((value) => (
          <option key={value} value={value}>
            {contactStatusLabels[value]}
          </option>
        ))}
      </select>{" "}
      <Button type="submit" disabled={pending}>
        Enregistrer le statut
      </Button>
    </form>
  );
}

export function DeleteContactForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState(deleteContact, initial);
  return (
    <form action={action} className="space-y-3">
      <Feedback state={state} />
      <input type="hidden" name="id" value={id} />
      <label className="flex items-center gap-2 text-xs text-gray-muted">
        <input type="checkbox" name="confirm" value="yes" required />
        Je confirme la suppression : elle est irréversible.
      </label>
      <Button type="submit" disabled={pending}>
        Supprimer la demande
      </Button>
    </form>
  );
}
