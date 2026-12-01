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

/**
 * E-mail settings that would leave notifications undelivered in production.
 * Never a refusal: contact requests are stored in the database first.
 */
export function findEmailWarnings(env: NodeJS.ProcessEnv = process.env): string[] {
  const provider = (env.EMAIL_PROVIDER || "console").trim().toLowerCase();
  if (provider !== "resend" && provider !== "brevo") {
    return ["EMAIL_PROVIDER does not deliver (expected resend or brevo)"];
  }
  return ["EMAIL_API_KEY", "EMAIL_FROM", "CONTACT_NOTIFICATION_TO"]
    .filter((name) => !env[name]?.trim())
    .map((name) => `${name} is missing`);
}

export function warnProductionEmail(
  env: NodeJS.ProcessEnv = process.env,
  warn: (message: string) => void = console.warn,
): void {
  if (env.NODE_ENV !== "production") {
    return;
  }
  const warnings = findEmailWarnings(env);
  if (warnings.length > 0) {
    warn(
      `[startup] E-mail notifications are NOT delivered: ${warnings.join("; ")}. Contact requests stay available in /admin/contacts.`,
    );
  }
}
