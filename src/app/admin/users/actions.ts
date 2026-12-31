"use server";

import { scheduleDelivery } from "@/lib/email/schedule";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import { getPrisma } from "@/lib/prisma";
import { issue, revokeLinks } from "@/lib/email/tokens";

export async function manageAccount(id: string, _state: string, form: FormData) {
  const actor = await requireAdmin();
  if (typeof id !== "string" || id.length > 120 || id === actor.id || form.get("confirm") !== "on") return "Confirm the change for another account.";
  const operation = form.get("operation");
  const result = await getPrisma().$transaction(async tx => {
    // Serialize access changes so two administrators cannot revoke each other simultaneously.
    await tx.$queryRaw`SELECT id FROM "User" WHERE id IN (${actor.id}, ${id}) ORDER BY id FOR UPDATE`;
    const authorized = await tx.user.count({ where: { id: actor.id, role: "ADMIN", isActive: true, emailVerifiedAt: { not: null } } });
    if (!authorized) return "Refresh your account access.";
    const target = await tx.user.findUnique({ where: { id },
      select: { id: true, email: true, role: true, isActive: true, emailVerifiedAt: true, localLoginEnabled: true },
    });
    if (!target) return "Account unavailable.";
    if (operation === "reset") {
      if (!target.isActive || !target.emailVerifiedAt || !target.localLoginEnabled) return "The account must be active and verified.";
      const recent = await tx.emailJob.count({ where: { userId: id, kind: "RESET", createdAt: { gt: new Date(Date.now() - 60000) } } });
      if (recent) return "Wait one minute before sending another link.";
      await revokeLinks(tx, id);
      await issue(tx, target, "RESET");
    } else {
      const role = form.get("role");
      if (operation !== "save" || (role !== "ADMIN" && role !== "USER")) return "Choose an account role.";
      const isActive = form.get("active") === "on";
      if (role === "ADMIN" && (!target.emailVerifiedAt || !target.localLoginEnabled)) return "Verify the account first.";
      if (role === target.role && isActive === target.isActive) return "No changes selected.";
      await tx.user.update({ where: { id }, data: { role, isActive } });
      await tx.authSession.deleteMany({ where: { userId: id } });
      await revokeLinks(tx, id);
    }
    await tx.auditLog.create({ data: { userId: actor.id, entityType: "User", entityId: id, action: "UPDATE",
      summary: operation === "reset" ? "Password reset requested" : "Account access updated",
      changes: { previousRole: target.role, previouslyActive: target.isActive, operation,
        role: operation === "reset" ? target.role : String(form.get("role")), active: operation === "reset" ? target.isActive : form.has("active") },
    } });
    return "";
  });
  if (!result && operation === "reset") scheduleDelivery();
  revalidatePath("/admin/users");
  return result;
}

export async function assignAccess(id: string, _state: string, form: FormData) {
  const admin = await requireAdmin();
  const code = String(form.get("code") ?? "").trim();
  if (!code || code.length > 50) return "Enter the scheme code.";
  const error = await getPrisma().$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "Scheme" WHERE code = ${code} FOR UPDATE`;
    const scheme = await tx.scheme.findFirst({ where: { code, isArchived: false }, select: { id: true, ownerId: true, status: true } });
    if (!scheme || scheme.status === "DRAFT") return "Choose an active, submitted scheme.";
    if (scheme.ownerId === id) return "This user already owns the scheme.";
    const eligible = await tx.user.count({ where: { id, role: "USER", emailVerifiedAt: { not: null }, isActive: true } });
    if (!eligible) return "Only active, verified users can receive access.";
    const created = await tx.schemeMembership.createMany({ data: [{ schemeId: scheme.id, userId: id }], skipDuplicates: true });
    if (!created.count) return "This scheme is already assigned.";
    await tx.notification.create({ data: { userId: id, message: "Scheme access granted · " + code } });
    await tx.auditLog.create({ data: { userId: admin.id, entityType: "Scheme", entityId: scheme.id, action: "UPDATE",
      summary: "Scheme access assigned", changes: { userId: id } } });
    return "";
  });
  revalidatePath("/admin/users/" + id);
  return error;
}
