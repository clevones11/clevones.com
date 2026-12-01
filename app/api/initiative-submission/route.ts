import { NextResponse } from "next/server";

import { trackAnalyticsEvent } from "@/lib/analytics/track";
import { consumeContactSubmission } from "@/lib/contact-rate-limit";
import { contactUnavailableMessage, recordContactSubmission } from "@/lib/contact/submit";
import { prisma } from "@/lib/db/prisma";
import { getClientIp } from "@/lib/http/client-ip";
import { readJsonBody } from "@/lib/http/read-json-body";
import { assertSameOriginMutation } from "@/lib/http/same-origin";
import { consumeQuota, RATE_LIMIT_POLICIES } from "@/lib/security/rate-limit";
import { rateLimitStore } from "@/lib/security/rate-limit-store";
import { logInitiativeSubmissionInDevelopment } from "@/lib/initiative-submission-log";
import {
  formatInitiativeSubmissionErrors,
  initiativeSubmissionSchema,
} from "@/lib/validation/initiative-submission";

const MAX_BODY_BYTES = 64 * 1024;

export async function POST(request: Request) {
  if (!assertSameOriginMutation(request).ok) {
    return NextResponse.json(
      {
        success: false,
        error: "This submission was refused. Please use the form on clevones.com.",
      },
      { status: 403 },
    );
  }

  // Two layers: in-process counter, then the shared PostgreSQL quota. If the
  // database is unreachable the first layer still applies.
  const ip = getClientIp(request);
  let rateLimit: { limited: false } | { limited: true; retryAfterSeconds: number } =
    consumeContactSubmission(ip);
  if (!rateLimit.limited) {
    rateLimit = await consumeQuota(rateLimitStore, RATE_LIMIT_POLICIES.contactIp, ip).catch(
      () => ({ limited: false }) as const,
    );
  }
  if (rateLimit.limited) {
    return NextResponse.json(
      {
        success: false,
        error: "Too many submissions. Please try again in a few minutes.",
      },
      {
        status: 429,
        headers: { "Retry-After": String(rateLimit.retryAfterSeconds) },
      },
    );
  }

  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) {
    return NextResponse.json(
      { success: false, error: "The submission is too large." },
      { status: 413 },
    );
  }

  const json = await readJsonBody(request);

  if (!json.ok) {
    return NextResponse.json(
      {
        success: false,
        error:
          "The submission could not be processed. Please verify the form and try again.",
      },
      { status: 400 },
    );
  }

  const parsed = initiativeSubmissionSchema.safeParse(json.body);

  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        errors: formatInitiativeSubmissionErrors(parsed.error),
      },
      { status: 400 },
    );
  }

  const submission = parsed.data;
  try {
    logInitiativeSubmissionInDevelopment(submission);

    await recordContactSubmission(submission, ip, prisma);

    const isProduct = submission.intent === "product";

    await trackAnalyticsEvent({
      name: "FORM_SUBMIT",
      path: "/api/initiative-submission",
      label: isProduct ? "product" : "initiative",
    });
    await trackAnalyticsEvent({
      name: "COMMERCIAL_ACTION",
      path: "/api/initiative-submission",
      label: isProduct
        ? `product:${submission.product}`
        : "initiative",
    });

    return NextResponse.json({
      success: true,
      message: isProduct
        ? "Your product inquiry has been received."
        : "Your structured initiative has been received for institutional review.",
    });
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: contactUnavailableMessage(submission.locale),
      },
      { status: 500 },
    );
  }
}
