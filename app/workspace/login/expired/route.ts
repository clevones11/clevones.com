import { redirect } from "next/navigation";

import { workspaceRoutes } from "@/lib/workspace/routes";
import { clearStaffSessionCookie, getOptionalStaffActor } from "@/lib/workspace/session";

export const dynamic = "force-dynamic";

/** Drops a revoked or invalid session. A valid session is never closed here. */
export async function GET() {
  if (await getOptionalStaffActor()) {
    redirect(workspaceRoutes.home);
  }
  await clearStaffSessionCookie();
  redirect(workspaceRoutes.login);
}
