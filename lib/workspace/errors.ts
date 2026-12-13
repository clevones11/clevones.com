import type { WorkspaceErrorCode } from "@/lib/workspace/content";

/** Expected refusal, shown to the user in their language. `forbidden` answers 403. */
export class WorkspaceError extends Error {
  constructor(readonly code: WorkspaceErrorCode | "forbidden") {
    super(code);
    this.name = "WorkspaceError";
  }
}
