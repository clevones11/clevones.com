/**
 * Step-up: sensitive actions need a second factor verified less than ten
 * minutes ago. Its time travels in the signed session JWT (`mfa_at`).
 */
export const STEP_UP_MAX_AGE_SECONDS = 10 * 60;
export const STEP_UP_REQUIRED_CODE = "STEP_UP_REQUIRED";
export const STEP_UP_MESSAGE =
  "Confirmation MFA requise : ouvrez « Confirmer mon identité », saisissez un code, puis recommencez.";

export function nowSeconds(now = Date.now()): number {
  return Math.floor(now / 1000);
}

export function isStepUpFresh(mfaVerifiedAt: number | null | undefined, now = Date.now()): boolean {
  if (typeof mfaVerifiedAt !== "number" || !Number.isFinite(mfaVerifiedAt)) {
    return false;
  }
  const age = nowSeconds(now) - mfaVerifiedAt;
  return age >= 0 && age < STEP_UP_MAX_AGE_SECONDS;
}
