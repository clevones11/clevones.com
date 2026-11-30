import { redirect } from "next/navigation";

import { clearPortalSessionCookie } from "@/lib/auth/portal-session";
import { getOptionalPortalActor } from "@/lib/auth/require-portal";
import { authRoutes, platformRoutes } from "@/lib/auth/routes";

export const dynamic = "force-dynamic";

/** Drops a revoked or invalid session. A valid session is never closed here. */
export async function GET() {
  if (await getOptionalPortalActor()) {
    redirect(platformRoutes.portal);
  }
  await clearPortalSessionCookie();
  redirect(authRoutes.signIn);
}
