import type { EmailMessage, EmailProvider, EmailSendResult } from "@/lib/email/types";

export const EMAIL_TIMEOUT_MS = 5000;

export type HttpEmailConfig = {
  apiKey: string;
  /** `address@domain` or `Name <address@domain>`. */
  from: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
};

export function parseSender(from: string): { email: string; name?: string } {
  const match = /^(.*)<([^<>]+)>$/.exec(from.trim());
  if (!match) {
    return { email: from.trim() };
  }
  const name = match[1]!.trim().replace(/^"|"$/g, "");
  return { email: match[2]!.trim(), ...(name ? { name } : {}) };
}

/**
 * One HTTPS call. Errors are short codes: the response body, the key and the
 * message never reach a log or an error string.
 */
async function post(
  provider: string,
  config: HttpEmailConfig,
  url: string,
  headers: Record<string, string>,
  body: unknown,
  idOf: (json: Record<string, unknown>) => unknown,
): Promise<EmailSendResult> {
  const fail = (error: string, retryable: boolean): EmailSendResult => ({
    ok: false,
    provider,
    error,
    retryable,
    attempts: 1,
  });
  let response: Response;
  try {
    response = await (config.fetchImpl ?? fetch)(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", ...headers },
      body: JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.timeout(config.timeoutMs ?? EMAIL_TIMEOUT_MS),
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    return fail(timedOut ? "timeout" : "network", true);
  }
  if (!response.ok) {
    return fail(`http_${response.status}`, response.status >= 500 || response.status === 429);
  }
  const json = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  const id = idOf(json);
  return { ok: true, provider, attempts: 1, ...(typeof id === "string" ? { messageId: id } : {}) };
}

export function createResendEmailProvider(config: HttpEmailConfig): EmailProvider {
  return {
    name: "resend",
    send: (message: EmailMessage) =>
      post(
        "resend",
        config,
        "https://api.resend.com/emails",
        {
          Authorization: `Bearer ${config.apiKey}`,
          ...(message.idempotencyKey ? { "Idempotency-Key": message.idempotencyKey } : {}),
        },
        {
          from: config.from,
          to: message.to.map((item) => item.email),
          ...(message.cc?.length ? { cc: message.cc.map((item) => item.email) } : {}),
          subject: message.subject,
          text: message.text,
          ...(message.replyTo ? { reply_to: message.replyTo } : {}),
        },
        (json) => json.id,
      ),
  };
}

export function createBrevoEmailProvider(config: HttpEmailConfig): EmailProvider {
  return {
    name: "brevo",
    send: (message: EmailMessage) =>
      post(
        "brevo",
        config,
        "https://api.brevo.com/v3/smtp/email",
        { "api-key": config.apiKey },
        {
          sender: parseSender(config.from),
          to: message.to,
          ...(message.cc?.length ? { cc: message.cc } : {}),
          subject: message.subject,
          textContent: message.text,
          ...(message.replyTo ? { replyTo: { email: message.replyTo } } : {}),
        },
        (json) => json.messageId,
      ),
  };
}
