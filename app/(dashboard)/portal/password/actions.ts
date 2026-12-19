"use server";

import { redirect } from "next/navigation";

import type { PasswordChangeState } from "@/components/auth/password-change-form";
import { changeOwnPassword, readPasswordChangeInput } from "@/lib/auth/password-change";
import { PASSWORD_CHANGE_ERRORS_FR } from "@/lib/auth/password-change-labels";
import { readPortalSessionClaims, setPortalSessionCookie } from "@/lib/auth/portal-session";
import { getRequestAuditContext } from "@/lib/auth/request-context";
import { getPortalActorAwaitingPasswordChange } from "@/lib/auth/require-portal";
import { authRoutes, platformRoutes } from "@/lib/auth/routes";

/** T105: first password chosen by a client whose account was created by an administrator. */
export async function changePortalPassword(
  _state: PasswordChangeState,
  formData: FormData,
): Promise<PasswordChangeState> {
  const actor = await getPortalActorAwaitingPasswordChange();
  if (!actor) {
    redirect(authRoutes.sessionExpired);
  }
  const result = await changeOwnPassword(actor.id, readPasswordChangeInput(formData), "portal", await getRequestAuditContext());
  if (!result.ok) {
    return result.reason === "current"
      ? { error: PASSWORD_CHANGE_ERRORS_FR.current }
      : { error: PASSWORD_CHANGE_ERRORS_FR.invalid, messages: result.messages };
  }
  const claims = await readPortalSessionClaims();
  if (claims) {
    await setPortalSessionCookie(claims);
  }
  redirect(platformRoutes.portal);
}
