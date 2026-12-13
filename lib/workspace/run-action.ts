import "server-only";

import { forbidden, notFound } from "next/navigation";

import { ReportAccessError, type ReportDetail, loadReportForActor } from "@/lib/workspace/access";
import { prisma } from "@/lib/db/prisma";
import type { WorkspaceErrorCode } from "@/lib/workspace/content";
import { WorkspaceError } from "@/lib/workspace/errors";
import type { StaffActor } from "@/lib/workspace/roles";

type Outcome<T> = { ok: true; value: T } | { ok: false; error: WorkspaceErrorCode };

/**
 * Turns expected refusals into a code for the form, and access refusals into
 * 403/404. Unexpected errors are swallowed without their message: it could
 * quote the content of a report in the logs. Never call `redirect` inside.
 */
export async function runAction<T>(work: () => Promise<T>): Promise<Outcome<T>> {
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    if (error instanceof ReportAccessError) {
      return error.status === 403 ? forbidden() : notFound();
    }
    if (error instanceof WorkspaceError) {
      return error.code === "forbidden" ? forbidden() : { ok: false, error: error.code };
    }
    console.error("WORKSPACE_ACTION_FAILED", error instanceof Error ? error.name : "unknown");
    return { ok: false, error: "unavailable" };
  }
}

/** Page version of `loadReportForActor`: real 403 or 404 responses. */
export async function loadReportPage(actor: StaffActor, id: string): Promise<ReportDetail> {
  try {
    return await loadReportForActor(actor, id, prisma);
  } catch (error) {
    if (error instanceof ReportAccessError) {
      return error.status === 403 ? forbidden() : notFound();
    }
    throw error;
  }
}
