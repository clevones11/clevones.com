"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { auditActions, writeAuditLog } from "@/lib/admin/audit";
import { getRequestAuditContext } from "@/lib/auth/request-context";
import { requireAdmin } from "@/lib/auth/require-admin";
import { adminRoutes } from "@/lib/auth/routes";
import { isStepUpFresh, STEP_UP_MESSAGE } from "@/lib/auth/step-up";
import { contactStatusSchema } from "@/lib/contact/admin";
import { prisma } from "@/lib/db/prisma";

export type ContactActionState = { error?: string; message?: string };

const NOT_FOUND = "Demande introuvable.";

export async function changeContactStatus(
  _state: ContactActionState,
  formData: FormData,
): Promise<ContactActionState> {
  const actor = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const status = contactStatusSchema.safeParse(formData.get("status"));
  if (!id || !status.success) {
    return { error: "Statut invalide." };
  }
  const ctx = await getRequestAuditContext();
  const changed = await prisma.$transaction(async (tx) => {
    const before = await tx.contactSubmission.findUnique({ where: { id }, select: { status: true } });
    if (!before) {
      return false;
    }
    await tx.contactSubmission.update({ where: { id }, data: { status: status.data } });
    await writeAuditLog(
      {
        actorId: actor.id,
        action: auditActions.CONTACT_STATUS_CHANGED,
        entityType: "ContactSubmission",
        entityId: id,
        metadata: { from: before.status, to: status.data },
        ...ctx,
      },
      tx,
    );
    return true;
  });
  if (!changed) {
    return { error: NOT_FOUND };
  }
  revalidatePath(adminRoutes.contacts);
  revalidatePath(`${adminRoutes.contacts}/${id}`);
  return { message: "Statut enregistré." };
}

export async function deleteContact(
  _state: ContactActionState,
  formData: FormData,
): Promise<ContactActionState> {
  const actor = await requireAdmin();
  if (!isStepUpFresh(actor.mfaVerifiedAt)) {
    return { error: STEP_UP_MESSAGE };
  }
  const id = String(formData.get("id") ?? "");
  if (!id || formData.get("confirm") !== "yes") {
    return { error: "Confirmez la suppression." };
  }
  const ctx = await getRequestAuditContext();
  const deleted = await prisma.$transaction(async (tx) => {
    const { count } = await tx.contactSubmission.deleteMany({ where: { id } });
    if (count === 1) {
      await writeAuditLog(
        {
          actorId: actor.id,
          action: auditActions.CONTACT_DELETED,
          entityType: "ContactSubmission",
          entityId: id,
          metadata: {},
          ...ctx,
        },
        tx,
      );
    }
    return count === 1;
  });
  if (!deleted) {
    return { error: NOT_FOUND };
  }
  revalidatePath(adminRoutes.contacts);
  redirect(adminRoutes.contacts);
}
