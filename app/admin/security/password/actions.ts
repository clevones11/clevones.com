"use server";

import { redirect } from "next/navigation";

import type { PasswordChangeState } from "@/components/auth/password-change-form";
import { changeOwnPassword, readPasswordChangeInput } from "@/lib/auth/password-change";
import { PASSWORD_CHANGE_ERRORS_FR } from "@/lib/auth/password-change-labels";
import { getRequestAuditContext } from "@/lib/auth/request-context";
import { getAdminActorAwaitingPasswordChange } from "@/lib/auth/require-admin";
import { adminRoutes } from "@/lib/auth/routes";
import { readAdminSessionClaims, setAdminSessionCookie } from "@/lib/auth/session";

/** T105: first password chosen by the holder of an account created by an administrator. */
export async function changeAdminPassword(
  _state: PasswordChangeState,
  formData: FormData,
): Promise<PasswordChangeState> {
  const actor = await getAdminActorAwaitingPasswordChange();
  if (!actor) {
    redirect(adminRoutes.sessionExpired);
  }
  const result = await changeOwnPassword(actor.id, readPasswordChangeInput(formData), "admin", await getRequestAuditContext());
  if (!result.ok) {
    return result.reason === "current"
      ? { error: PASSWORD_CHANGE_ERRORS_FR.current }
      : { error: PASSWORD_CHANGE_ERRORS_FR.invalid, messages: result.messages };
  }
  // Every other session is revoked; this one continues with the new version.
  const claims = await readAdminSessionClaims();
  if (claims) {
    await setAdminSessionCookie(claims);
  }
  redirect(adminRoutes.dashboard);
}
