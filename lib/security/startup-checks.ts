/**
 * Production refuses to start with a missing, short, default or low-entropy
 * secret. Messages name the variable, never its value. No test flag skips it.
 */
const KNOWN_DEFAULTS = [/^ci-only/i, /not-for-production/i, /change-?me/i, /^(secret|password|test|example)/i];

function distinctBytes(value: Uint8Array): number {
  return new Set(value).size;
}

export function findWeakSecrets(env: NodeJS.ProcessEnv = process.env): string[] {
  const weak: string[] = [];
  const auth = env.AUTH_SECRET ?? "";
  if (
    auth.length < 32 ||
    distinctBytes(Buffer.from(auth)) < 10 ||
    KNOWN_DEFAULTS.some((pattern) => pattern.test(auth))
  ) {
    weak.push("AUTH_SECRET");
  }
  const key = Buffer.from(env.MFA_ENCRYPTION_KEY ?? "", "base64");
  if (key.length !== 32 || distinctBytes(key) < 10) {
    weak.push("MFA_ENCRYPTION_KEY");
  }
  try {
    const password = new URL(env.DATABASE_URL ?? "").password;
    if (!password || password === "PASSWORD") {
      weak.push("DATABASE_URL");
    }
  } catch {
    weak.push("DATABASE_URL");
  }
  return weak;
}

export function assertProductionSecrets(env: NodeJS.ProcessEnv = process.env): void {
  if (env.NODE_ENV !== "production") {
    return;
  }
  const weak = findWeakSecrets(env);
  if (weak.length > 0) {
    throw new Error(`Refusing to start: weak, default or missing secret(s): ${weak.join(", ")}.`);
  }
}
