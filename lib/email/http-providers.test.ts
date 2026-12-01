import assert from "node:assert/strict";
import { test } from "node:test";

import { createBrevoEmailProvider, createResendEmailProvider, parseSender } from "@/lib/email/http-providers";
import { resolveEmailProviderFromEnv, sendEmail } from "@/lib/email/send";

const message = {
  to: [{ email: "inbox@example.test" }],
  subject: "s",
  text: "t",
  replyTo: "client@example.test",
  idempotencyKey: "contact-1",
};

function fakeFetch(responses: Array<() => Response>) {
  const calls: Array<{ url: string; init: RequestInit; body: Record<string, unknown> }> = [];
  const impl = (async (url: string, init: RequestInit) => {
    calls.push({ url, init, body: JSON.parse(String(init.body)) });
    return responses[Math.min(calls.length, responses.length) - 1]!();
  }) as unknown as typeof fetch;
  return { calls, impl };
}
const json = (status: number, body: unknown) => () => new Response(JSON.stringify(body), { status });

test("resend request", async () => {
  const { calls, impl } = fakeFetch([json(200, { id: "r1" })]);
  const result = await createResendEmailProvider({ apiKey: "k", from: "C <c@x.test>", fetchImpl: impl }).send(message);
  assert.deepEqual(result, { ok: true, provider: "resend", attempts: 1, messageId: "r1" });
  assert.equal(calls[0]!.url, "https://api.resend.com/emails");
  const headers = calls[0]!.init.headers as Record<string, string>;
  assert.equal(headers.Authorization, "Bearer k");
  assert.equal(headers["Idempotency-Key"], "contact-1");
  assert.deepEqual(calls[0]!.body, { from: "C <c@x.test>", to: ["inbox@example.test"], subject: "s", text: "t", reply_to: "client@example.test" });
});

test("brevo request", async () => {
  const { calls, impl } = fakeFetch([json(201, { messageId: "<b1>" })]);
  const result = await createBrevoEmailProvider({ apiKey: "k", from: "C <c@x.test>", fetchImpl: impl }).send(message);
  assert.equal(result.messageId, "<b1>");
  assert.equal(calls[0]!.url, "https://api.brevo.com/v3/smtp/email");
  assert.equal((calls[0]!.init.headers as Record<string, string>)["api-key"], "k");
  assert.deepEqual(calls[0]!.body, { sender: { email: "c@x.test", name: "C" }, to: [{ email: "inbox@example.test" }], subject: "s", textContent: "t", replyTo: { email: "client@example.test" } });
});

test("5xx and 429 are retried, 4xx is not, and errors are short codes", async () => {
  const flaky = fakeFetch([json(503, { m: "client@example.test" }), json(429, {}), json(200, { id: "ok" })]);
  const ok = await sendEmail(message, { provider: createResendEmailProvider({ apiKey: "k", from: "a@b.test", fetchImpl: flaky.impl }) });
  assert.equal(ok.ok, true);
  assert.equal(flaky.calls.length, 3);

  const refused = fakeFetch([json(401, { m: "secret-key client@example.test" })]);
  const ko = await sendEmail(message, { provider: createBrevoEmailProvider({ apiKey: "secret-key", from: "a@b.test", fetchImpl: refused.impl }) });
  assert.equal(ko.ok, false);
  assert.equal(refused.calls.length, 1);
  assert.equal(ko.error, "http_401");
  assert.doesNotMatch(JSON.stringify(ko), /secret-key|example/);
});

test("a silent provider times out", async () => {
  const impl = ((_url: string, init: RequestInit) =>
    new Promise((_resolve, reject) => {
      const guard = setTimeout(() => reject(new Error("guard")), 5000);
      init.signal!.addEventListener("abort", () => {
        clearTimeout(guard);
        reject(init.signal!.reason);
      });
    })) as unknown as typeof fetch;
  const result = await createResendEmailProvider({ apiKey: "k", from: "a@b.test", fetchImpl: impl, timeoutMs: 20 }).send(message);
  assert.equal(result.error, "timeout");
  assert.equal(result.retryable, true);
});

test("provider selection never pretends to deliver", () => {
  const pick = (env: Record<string, string>) => resolveEmailProviderFromEnv(env as unknown as NodeJS.ProcessEnv).name;
  assert.equal(pick({}), "console");
  assert.equal(pick({ EMAIL_PROVIDER: "resend" }), "unconfigured");
  assert.equal(pick({ EMAIL_PROVIDER: "brevo", EMAIL_API_KEY: "k" }), "unconfigured");
  assert.equal(pick({ EMAIL_PROVIDER: "Resend", EMAIL_API_KEY: "k", EMAIL_FROM: "a@b.test" }), "resend");
  assert.equal(pick({ EMAIL_PROVIDER: "brevo", EMAIL_API_KEY: "k", EMAIL_FROM: "a@b.test" }), "brevo");
  assert.deepEqual(parseSender("a@b.test"), { email: "a@b.test" });
});
