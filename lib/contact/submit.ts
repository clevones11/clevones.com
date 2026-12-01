import type { PrismaClient } from "@prisma/client";

import { company } from "@/lib/constants/company";
import { prepareInitiativeSubmissionEmail } from "@/lib/initiative-submission-email";
import { resolveEmailProviderFromEnv, sendEmail } from "@/lib/email/send";
import { initiativeEmailTemplate } from "@/lib/email/templates";
import type { EmailProvider } from "@/lib/email/types";
import { UNKNOWN_CLIENT_IP } from "@/lib/http/client-ip";
import { fingerprintSubject, RATE_LIMIT_POLICIES } from "@/lib/security/rate-limit";
import type { InitiativeSubmissionPayload } from "@/lib/validation/initiative-submission";

type ContactClient = { contactSubmission: Pick<PrismaClient["contactSubmission"], "create"> };

/** Row to insert: only what the team needs to answer, never the raw IP. */
export function toContactRecord(submission: InitiativeSubmissionPayload, ip: string) {
  const { intent, locale, organizationName, contactPerson, professionalEmail, phone, ...details } =
    submission;
  return {
    intent,
    locale,
    organizationName,
    contactPerson,
    professionalEmail,
    phone: phone || null,
    details,
    ipHash:
      ip === UNKNOWN_CLIENT_IP ? null : fingerprintSubject(RATE_LIMIT_POLICIES.contactIp.scope, ip),
  };
}

/**
 * The request is stored first and throws if it cannot be. The notification
 * comes second and can never turn a stored request into a failure.
 */
export async function recordContactSubmission(
  submission: InitiativeSubmissionPayload,
  ip: string,
  client: ContactClient,
  options: { provider?: EmailProvider; env?: NodeJS.ProcessEnv } = {},
): Promise<{ id: string; notified: boolean }> {
  const { id } = await client.contactSubmission.create({
    data: toContactRecord(submission, ip),
    select: { id: true },
  });

  let notified = false;
  try {
    const env = options.env ?? process.env;
    const provider = options.provider ?? resolveEmailProviderFromEnv(env);
    const message = initiativeEmailTemplate(
      prepareInitiativeSubmissionEmail(submission),
      submission.locale,
      env.CONTACT_NOTIFICATION_TO?.trim(),
    );
    const result = await sendEmail(
      { ...message, idempotencyKey: `contact-${id}` },
      { provider, maxAttempts: 3, retryDelayMs: 0 },
    );
    notified = result.ok;
    if (!result.ok) {
      console.warn(`[contact] notification not sent id=${id} reason=${result.error ?? "unknown"}`);
    }
  } catch {
    console.warn(`[contact] notification not sent id=${id} reason=exception`);
  }
  return { id, notified };
}

/** Honest failure: nothing was recorded, here is how to reach CLEVONE. */
export function contactUnavailableMessage(locale: "fr" | "en"): string {
  const { phone, email } = company;
  return locale === "fr"
    ? `Votre demande n'a PAS été enregistrée : une erreur technique est survenue. Contactez-nous par téléphone / WhatsApp au ${phone.display} ou à ${email.display}.`
    : `Your request was NOT recorded: a technical error occurred. Please reach us by phone / WhatsApp at ${phone.display} or at ${email.display}.`;
}
