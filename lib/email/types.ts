export type EmailAddress = {
  email: string;
  name?: string;
};

export type EmailMessage = {
  to: EmailAddress[];
  cc?: EmailAddress[];
  subject: string;
  text: string;
  html?: string;
  locale?: "fr" | "en";
  headers?: Record<string, string>;
  replyTo?: string;
  /** Same key on every retry: the provider drops duplicates when it can. */
  idempotencyKey?: string;
};

export type EmailSendResult = {
  ok: boolean;
  provider: string;
  messageId?: string;
  error?: string;
  /** false: the same request would fail again (bad key, refused content). */
  retryable?: boolean;
  attempts: number;
};

export type EmailProvider = {
  readonly name: string;
  send(message: EmailMessage): Promise<EmailSendResult>;
};
