import { resolveEmailProviderFromEnv, sendEmail } from "@/lib/email/send";
import type { EmailProvider } from "@/lib/email/types";

/**
 * Security e-mails, only through a provider that really delivers (resend or
 * brevo). Without one, the audit log is the record.
 */
const EVENTS = {
  MFA_ENABLED: "La double authentification vient d'être activée sur votre compte.",
  MFA_DISABLED: "La double authentification vient d'être désactivée sur votre compte.",
  PASSWORD_CHANGED: "Le mot de passe de votre compte vient d'être modifié.",
  ACCOUNT_LOCKED: "Les connexions à votre compte sont bloquées temporairement après plusieurs échecs.",
  SESSIONS_REVOKED: "Toutes les sessions de votre compte viennent d'être fermées.",
} as const;

export type SecurityEvent = keyof typeof EVENTS;

const NON_DELIVERING = new Set(["console", "memory", "test", "unconfigured"]);

export async function notifySecurityEvent(
  email: string,
  event: SecurityEvent,
  provider: EmailProvider = resolveEmailProviderFromEnv(),
): Promise<boolean> {
  if (NON_DELIVERING.has(provider.name)) {
    return false;
  }
  try {
    const result = await sendEmail(
      {
        to: [{ email }],
        subject: "Sécurité de votre compte CLEVONES",
        text: `${EVENTS[event]}\n\nSi vous n'êtes pas à l'origine de cette opération, contactez CLEVONE SARL.`,
        locale: "fr",
      },
      { provider, maxAttempts: 2 },
    );
    return result.ok;
  } catch {
    return false;
  }
}
