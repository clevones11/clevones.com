"use server";

import { redirect } from "next/navigation";

import type { PasswordChangeState } from "@/components/auth/password-change-form";
import { changeOwnPassword, readPasswordChangeInput } from "@/lib/auth/password-change";
import { getRequestAuditContext } from "@/lib/auth/request-context";
import { getWorkspacePage } from "@/lib/workspace/page";
import { workspaceRoutes } from "@/lib/workspace/routes";
import {
  assertWorkspaceMutation,
  getStaffActorAwaitingPasswordChange,
  refreshStaffSessionCookie,
} from "@/lib/workspace/session";

/** T105: first password chosen by a team member whose account was created by an administrator. */
export async function changeStaffPassword(
  _state: PasswordChangeState,
  formData: FormData,
): Promise<PasswordChangeState> {
  await assertWorkspaceMutation();
  const actor = await getStaffActorAwaitingPasswordChange();
  if (!actor) {
    redirect(workspaceRoutes.sessionExpired);
  }
  const result = await changeOwnPassword(
    actor.id,
    readPasswordChangeInput(formData),
    "workspace",
    await getRequestAuditContext(),
  );
  if (!result.ok) {
    const { t } = await getWorkspacePage();
    return result.reason === "current"
      ? { error: t.errors.password_current }
      : { error: t.errors.password_invalid, messages: result.messages };
  }
  // Every other session is revoked; this one continues with the new version.
  await refreshStaffSessionCookie(actor.id);
  redirect(workspaceRoutes.home);
}
