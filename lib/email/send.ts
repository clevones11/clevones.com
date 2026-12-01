import type { EmailMessage, EmailProvider, EmailSendResult } from "@/lib/email/types";
import { createBrevoEmailProvider, createResendEmailProvider } from "@/lib/email/http-providers";
import { createConsoleEmailProvider, createUnconfiguredEmailProvider } from "@/lib/email/providers";

export type EmailJournalEntry = {
  at: string;
  provider: string;
  recipients: number;
  ok: boolean;
  error?: string;
  messageId?: string;
  attempt: number;
};

/** Process memory only: bounded, no address and no subject. */
const MAX_JOURNAL = 200;
const journal: EmailJournalEntry[] = [];

export function getEmailJournal(): readonly EmailJournalEntry[] {
  return journal;
}

export function clearEmailJournal(): void {
  journal.length = 0;
}

export type SendEmailOptions = {
  provider?: EmailProvider;
  maxAttempts?: number;
  retryDelayMs?: number;
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Sends email via an abstracted provider with retries and an in-process journal.
 * Default provider is console (dev/test).
 */
export async function sendEmail(
  message: EmailMessage,
  options: SendEmailOptions = {},
): Promise<EmailSendResult> {
  const provider = options.provider ?? createConsoleEmailProvider();
  const maxAttempts = Math.max(1, options.maxAttempts ?? 3);
  const retryDelayMs = Math.max(0, options.retryDelayMs ?? 0);

  let last: EmailSendResult = {
    ok: false,
    provider: provider.name,
    error: "not_attempted",
    attempts: 0,
  };

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    last = await provider.send(message);
    last = { ...last, attempts: attempt };
    journal.push({
      at: new Date().toISOString(),
      provider: provider.name,
      recipients: message.to.length,
      ok: last.ok,
      error: last.error,
      messageId: last.messageId,
      attempt,
    });
    if (journal.length > MAX_JOURNAL) {
      journal.shift();
    }
    if (last.ok || last.retryable === false) {
      return last;
    }
    if (attempt < maxAttempts && retryDelayMs > 0) {
      await sleep(retryDelayMs);
    }
  }

  return last;
}

export function resolveEmailProviderFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): EmailProvider {
  const mode = (env.EMAIL_PROVIDER || "console").trim().toLowerCase();
  if (mode === "resend" || mode === "brevo") {
    const apiKey = env.EMAIL_API_KEY?.trim();
    const from = env.EMAIL_FROM?.trim();
    if (!apiKey || !from) {
      return createUnconfiguredEmailProvider();
    }
    return mode === "resend"
      ? createResendEmailProvider({ apiKey, from })
      : createBrevoEmailProvider({ apiKey, from });
  }
  return createConsoleEmailProvider();
}
