import { NextResponse } from "next/server";

import { ManagedUserError } from "@/lib/auth/managed-users";
import { getRequestAuditContext } from "@/lib/auth/request-context";
import { getOptionalAdminActor } from "@/lib/auth/require-admin";
import { resetStaffAccess } from "@/lib/auth/staff-access-reset";
import { stepUpRequiredResponse } from "@/lib/auth/step-up-response";
import { assertSameOriginMutation } from "@/lib/http/same-origin";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ userId: string }> };

/** T106: body `{ "resetMfa": boolean, "temporaryPassword": string | null }`. SUPER_ADMIN, step-up. */
export async function POST(request: Request, context: RouteContext) {
  const sameOrigin = assertSameOriginMutation(request);
  if (!sameOrigin.ok) {
    return sameOrigin.response;
  }
  const actor = await getOptionalAdminActor();
  if (!actor) {
    return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  }
  if (actor.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Réservé au SUPER_ADMIN." }, { status: 403 });
  }
  const stepUp = stepUpRequiredResponse(actor);
  if (stepUp) {
    return stepUp;
  }

  const body: unknown = await request.json().catch(() => null);
  const record = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const temporaryPassword =
    typeof record.temporaryPassword === "string" ? record.temporaryPassword.slice(0, 256) : null;
  const { userId } = await context.params;
  try {
    const user = await resetStaffAccess(
      actor,
      userId,
      { resetMfa: record.resetMfa === true, temporaryPassword },
      await getRequestAuditContext(),
    );
    return NextResponse.json({ id: user.id, sessionsRevoked: true }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    if (error instanceof ManagedUserError) {
      const status =
        error.code === "NOT_FOUND" ? 404 : error.code === "FORBIDDEN_TARGET" || error.code === "FORBIDDEN_ROLE" ? 403 : 400;
      return NextResponse.json({ error: error.message }, { status });
    }
    return NextResponse.json({ error: "Réinitialisation impossible." }, { status: 500 });
  }
}
