import type { WorkspaceErrorCode } from "@/lib/workspace/content";

export type WorkspaceActionState = { error?: WorkspaceErrorCode; existingId?: string; ok?: boolean };
