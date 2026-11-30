import { redirect } from "next/navigation";

import { getOptionalAdminActor } from "@/lib/auth/require-admin";
import { adminRoutes } from "@/lib/auth/routes";
import { clearAdminSessionCookie } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/** Drops a revoked or invalid session. A valid session is never closed here. */
export async function GET() {
  if (await getOptionalAdminActor()) {
    redirect(adminRoutes.dashboard);
  }
  await clearAdminSessionCookie();
  redirect(adminRoutes.login);
}
