"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { auditActions, writeAuditLog } from "@/lib/admin/audit";
import { secureCookieBase } from "@/lib/auth/cookie-names";
import { getRequestAuditContext } from "@/lib/auth/request-context";
import { WORKSPACE_LOCALE_COOKIE, resolveWorkspaceLocale } from "@/lib/workspace/content";
import { isWorkspacePath } from "@/lib/workspace/host";
import { workspaceRoutes } from "@/lib/workspace/routes";
import { assertWorkspaceMutation, clearStaffSessionCookie, getOptionalStaffActor } from "@/lib/workspace/session";

export async function switchWorkspaceLocale(formData: FormData): Promise<void> {
  await assertWorkspaceMutation();
  const locale = resolveWorkspaceLocale(String(formData.get("locale") ?? ""));
  (await cookies()).set(WORKSPACE_LOCALE_COOKIE, locale, { ...secureCookieBase(), maxAge: 365 * 24 * 60 * 60 });
  const path = (await headers()).get("x-pathname") ?? "";
  redirect(isWorkspacePath(path) ? path : workspaceRoutes.home);
}

export async function signOutStaff(): Promise<void> {
  await assertWorkspaceMutation();
  const actor = await getOptionalStaffActor();
  if (actor) {
    await writeAuditLog({
      actorId: actor.id,
      action: auditActions.STAFF_LOGOUT,
      entityType: "User",
      entityId: actor.id,
      ...(await getRequestAuditContext()),
    });
  }
  await clearStaffSessionCookie();
  redirect(workspaceRoutes.login);
}
