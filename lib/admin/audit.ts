import type { Prisma, PrismaClient } from "@prisma/client";

import { prisma } from "@/lib/db/prisma";

export const auditActions = {
  AUTH_LOGIN_SUCCESS: "AUTH_LOGIN_SUCCESS",
  AUTH_LOGIN_FAILURE: "AUTH_LOGIN_FAILURE",
  ADMIN_LOGOUT: "ADMIN_LOGOUT",
  USER_CREATED: "USER_CREATED",
  USER_DISABLED: "USER_DISABLED",
  DOCUMENT_GRANT_CREATED: "DOCUMENT_GRANT_CREATED",
  DOCUMENT_GRANT_REVOKED: "DOCUMENT_GRANT_REVOKED",
  MFA_ENROLLMENT_STARTED: "MFA_ENROLLMENT_STARTED",
  MFA_ENABLED: "MFA_ENABLED",
  MFA_LOGIN_SUCCESS: "MFA_LOGIN_SUCCESS",
  MFA_LOGIN_FAILED: "MFA_LOGIN_FAILED",
  MFA_RECOVERY_CODE_USED: "MFA_RECOVERY_CODE_USED",
  MFA_DISABLED: "MFA_DISABLED",
  MFA_ENROLLMENT_REQUIRED: "MFA_ENROLLMENT_REQUIRED",
  MFA_ENROLLMENT_FAILED: "MFA_ENROLLMENT_FAILED",
  STAFF_ROLE_CHANGED: "STAFF_ROLE_CHANGED",
  STAFF_LOGOUT: "STAFF_LOGOUT",
  REPORT_CREATED: "REPORT_CREATED",
  REPORT_UPDATED: "REPORT_UPDATED",
  REPORT_SUBMITTED: "REPORT_SUBMITTED",
  REPORT_CHANGES_REQUESTED: "REPORT_CHANGES_REQUESTED",
  REPORT_REVIEWED: "REPORT_REVIEWED",
  REPORT_COMMENTED: "REPORT_COMMENTED",
  REPORTS_EXPORTED: "REPORTS_EXPORTED",
  REPORTS_PURGED: "REPORTS_PURGED",
  METRIC_SAVED: "METRIC_SAVED",
  WEEKLY_TARGETS_SAVED: "WEEKLY_TARGETS_SAVED",
  CONTACT_VIEWED: "CONTACT_VIEWED",
  CONTACT_STATUS_CHANGED: "CONTACT_STATUS_CHANGED",
  CONTACT_EXPORTED: "CONTACT_EXPORTED",
  CONTACT_PRINTED: "CONTACT_PRINTED",
  PASSWORD_CHANGED: "PASSWORD_CHANGED",
  PASSWORD_CHANGE_FAILED: "PASSWORD_CHANGE_FAILED",
  STAFF_ACCESS_RESET: "STAFF_ACCESS_RESET",
  CONTACT_DELETED: "CONTACT_DELETED",
  CONTACT_PURGED: "CONTACT_PURGED",
  ACCOUNT_LOCKED: "ACCOUNT_LOCKED",
  SESSIONS_REVOKED: "SESSIONS_REVOKED",
  MFA_STEP_UP_SUCCESS: "MFA_STEP_UP_SUCCESS",
  MFA_STEP_UP_FAILED: "MFA_STEP_UP_FAILED",
  MFA_RECOVERY_CODES_REGENERATED: "MFA_RECOVERY_CODES_REGENERATED",
  CMS_PAGE_CREATED: "CMS_PAGE_CREATED",
  CMS_PAGE_UPDATED: "CMS_PAGE_UPDATED",
  CMS_PAGE_STATUS_CHANGED: "CMS_PAGE_STATUS_CHANGED",
  CMS_ENTRY_UPSERTED: "CMS_ENTRY_UPSERTED",
  CMS_ENTRY_STATUS_CHANGED: "CMS_ENTRY_STATUS_CHANGED",
  DOCUMENT_UPLOADED: "DOCUMENT_UPLOADED",
  DOCUMENT_DOWNLOADED: "DOCUMENT_DOWNLOADED",
  DOCUMENT_SOFT_DELETED: "DOCUMENT_SOFT_DELETED",
  DOCUMENT_ACCESS_DENIED: "DOCUMENT_ACCESS_DENIED",
  PAYMENT_CLEVONE_EVENT_CREATED: "PAYMENT_CLEVONE_EVENT_CREATED",
  PAYMENT_RECONCILE_EXECUTED: "PAYMENT_RECONCILE_EXECUTED",
  HUMAN_REVIEW_APPROVED: "HUMAN_REVIEW_APPROVED",
  HUMAN_REVIEW_REJECTED: "HUMAN_REVIEW_REJECTED",
  PAYMENT_VERIFIED_ACTIVATED: "PAYMENT_VERIFIED_ACTIVATED",
} as const;

export type AuditAction = (typeof auditActions)[keyof typeof auditActions];

type AuditClient = PrismaClient | Prisma.TransactionClient;

type JsonValue =
  | string
  | number
  | boolean
  | { [key: string]: JsonValue }
  | JsonValue[];

type WriteAuditLogInput = {
  actorId?: string | null;
  action: AuditAction;
  entityType?: string | null;
  entityId?: string | null;
  metadata?: JsonValue;
  ipAddress?: string | null;
  userAgent?: string | null;
};

export async function writeAuditLog(
  input: WriteAuditLogInput,
  client: AuditClient = prisma,
): Promise<void> {
  await client.auditLog.create({
    data: {
      actorId: input.actorId ?? null,
      action: input.action,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      metadata: input.metadata,
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
    },
  });
}

export const CRITICAL_AUTH_AUDIT_ACTIONS = [
  auditActions.AUTH_LOGIN_FAILURE,
  auditActions.MFA_LOGIN_FAILED,
] as const;

export type AuthAuditSignalCounts = {
  loginFailures: number;
  mfaFailures: number;
  mfaSuccesses: number;
  recoveryUsed: number;
  loginSuccesses: number;
};

export function isCriticalAuthAuditAction(action: string): boolean {
  return (
    action === auditActions.AUTH_LOGIN_FAILURE ||
    action === auditActions.MFA_LOGIN_FAILED
  );
}

/** Count auth/MFA audit actions only. Never inspect metadata, IPs, or secrets. */
export function countAuthAuditSignals(
  actions: readonly string[],
): AuthAuditSignalCounts {
  const counts: AuthAuditSignalCounts = {
    loginFailures: 0,
    mfaFailures: 0,
    mfaSuccesses: 0,
    recoveryUsed: 0,
    loginSuccesses: 0,
  };

  for (const action of actions) {
    if (action === auditActions.AUTH_LOGIN_FAILURE) {
      counts.loginFailures += 1;
    } else if (action === auditActions.MFA_LOGIN_FAILED) {
      counts.mfaFailures += 1;
    } else if (action === auditActions.MFA_LOGIN_SUCCESS) {
      counts.mfaSuccesses += 1;
    } else if (action === auditActions.MFA_RECOVERY_CODE_USED) {
      counts.recoveryUsed += 1;
    } else if (action === auditActions.AUTH_LOGIN_SUCCESS) {
      counts.loginSuccesses += 1;
    }
  }

  return counts;
}
