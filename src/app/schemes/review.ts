"use server";

import { scheduleDelivery } from "@/lib/email/schedule";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import { getPrisma } from "@/lib/prisma";
import { notify } from "@/lib/email/tokens";

export async function reviewDocument(id: string, version: number, _state: string, form: FormData) {
  const actor = await requireAdmin();
  const status = form.get("status");
  const feedback = String(form.get("feedback") ?? "").trim();
  if ((status !== "APPROVED" && status !== "REJECTED") || feedback.length > 2000 || (!feedback && status === "REJECTED")) {
    return "Choose a decision and include feedback for rejected documents.";
  }
  const error = await getPrisma().$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "Scheme" WHERE id=(SELECT "schemeId" FROM "Document" WHERE id=${id}) FOR UPDATE`;
    const document = await tx.document.findFirst({
      where: { id, deletedAt: null, scheme: { isArchived: false } },
      select: { uploadedById: true, reviewStatus: true, title: true, schemeId: true, versions: { take: 1, orderBy: { number: "desc" }, select: { number: true } } },
    });
    if (!document || (document.versions[0]?.number ?? 1) !== version) return "The document changed. Refresh and review the latest file.";
    if (document.reviewStatus !== "SUBMITTED") return "This version has already been reviewed.";
    await tx.document.update({ where: { id }, data: { reviewStatus: status, feedback: feedback || null } });
    if (document.uploadedById) await notify(tx, document.uploadedById, "REVIEW", document.title + " · " + status + (feedback ? " · " + feedback : ""));
    await tx.auditLog.create({ data: {
      userId: actor.id, entityType: "Document", entityId: id, action: "UPDATE", summary: "Document " + status.toLowerCase(),
      changes: { schemeId: document.schemeId, version, feedback },
    } });
    return "";
  });
  if (!error) scheduleDelivery();
  revalidatePath("/documents", "layout");
  return error;
}
