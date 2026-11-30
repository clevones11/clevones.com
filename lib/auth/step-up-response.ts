import { NextResponse } from "next/server";

import { isStepUpFresh, STEP_UP_MESSAGE, STEP_UP_REQUIRED_CODE } from "@/lib/auth/step-up";

/** 403 for API routes when the second factor is older than ten minutes. */
export function stepUpRequiredResponse(actor: { mfaVerifiedAt?: number }): NextResponse | null {
  if (isStepUpFresh(actor.mfaVerifiedAt)) {
    return null;
  }
  return NextResponse.json(
    { error: STEP_UP_MESSAGE, code: STEP_UP_REQUIRED_CODE },
    { status: 403, headers: { "Cache-Control": "no-store" } },
  );
}
