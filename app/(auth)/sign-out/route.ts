import { redirect } from "next/navigation";

import { clearPortalSessionCookie } from "@/lib/auth/portal-session";
import { authRoutes } from "@/lib/auth/routes";

export const dynamic = "force-dynamic";

/** Clears portal_session only. Cookies cannot be changed by a page render. */
export async function GET() {
  await clearPortalSessionCookie();
  redirect(authRoutes.signIn);
}
