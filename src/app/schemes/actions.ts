"use server";

import { AuditAction, Prisma, TaskStatus } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getPrisma } from "@/lib/prisma";
import { schemeInput, taskInput, taskPageSize } from "@/lib/monitoring";
import { canEditVisibleScheme, canManagePortfolio, eligibleAssignees, visibleSchemes } from "@/lib/scheme-access";
import { requireCurrentUser } from "@/lib/session";

type Actor = Awaited<ReturnType<typeof requireCurrentUser>>;

async function lockEditableScheme(tx: Prisma.TransactionClient, user: Actor, schemeId: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Scheme" WHERE "id" = ${schemeId} AND NOT "isArchived" FOR UPDATE
  `;
  if (!rows.length) return null;
  return tx.scheme.findFirst({ where: { id: schemeId, ...visibleSchemes(user) }, select: { id: true } });
}

export async function saveScheme(id: string | null, _state: string, form: FormData) {
  const user = await requireCurrentUser();
  if (!(id ? canEditVisibleScheme(user) : canManagePortfolio(user))) return "You do not have permission to save this scheme.";
  const parsed = schemeInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    return parsed.error.issues.find((issue) => issue.path.length === 0)?.message
      ?? "Check the scheme details and enter the approved cost with up to two decimal places.";
  }

  let schemeId: string | null;
  try {
    schemeId = await getPrisma().$transaction(async (tx) => {
      if (id && !(await lockEditableScheme(tx, user, id))) return null;
      const scheme = id
        ? await tx.scheme.update({ where: { id }, data: parsed.data, select: { id: true } })
        : await tx.scheme.create({ data: parsed.data, select: { id: true } });
      await tx.auditLog.create({ data: {
        userId: user.id, entityType: "Scheme", entityId: scheme.id,
        action: id ? AuditAction.UPDATE : AuditAction.CREATE,
        summary: id ? "Scheme details updated" : "Scheme created",
      } });
      return scheme.id;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return "That scheme code is already in use.";
    }
    throw error;
  }
  if (!schemeId) return "This scheme is archived or outside your assignments.";
  revalidatePath("/");
  redirect(`/schemes/${schemeId}`);
}

export async function archiveScheme(id: string, _state: string, form: FormData) {
  const user = await requireCurrentUser();
  if (!canManagePortfolio(user)) return "You do not have permission to archive schemes.";
  if (form.get("confirm") !== "on") return "Confirm that you want to archive the scheme.";
  const archived = await getPrisma().$transaction(async (tx) => {
    if (!(await lockEditableScheme(tx, user, id))) return false;
    await tx.scheme.update({ where: { id }, data: { isArchived: true } });
    await tx.auditLog.create({ data: {
      userId: user.id, entityType: "Scheme", entityId: id,
      action: AuditAction.UPDATE, summary: "Scheme archived", changes: { isArchived: true },
    } });
    return true;
  });
  if (!archived) return "This scheme is already archived or unavailable.";
  revalidatePath("/");
  redirect("/?archived=1");
}

export async function deleteScheme(id: string, expectedTasks: number, _state: string, form: FormData) {
  const user = await requireCurrentUser();
  if (!canManagePortfolio(user)) return "Only administrators can delete schemes.";
  if (form.get("confirm") !== "on") return "Confirm scheme deletion first.";

  const error = await getPrisma().$transaction(async (tx) => {
    if (!(await lockEditableScheme(tx, user, id))) return "This scheme is archived or unavailable.";
    const count = await tx.task.count({ where: { schemeId: id } });
    if (count !== expectedTasks) return "The task count changed. Refresh the list and review the scheme again.";

    // Task uses ON DELETE RESTRICT. Other scheme records cascade in PostgreSQL.
    await tx.task.deleteMany({ where: { schemeId: id } });
    const scheme = await tx.scheme.delete({ where: { id }, select: { code: true } });
    await tx.auditLog.create({ data: {
      userId: user.id, entityType: "Scheme", entityId: id, action: AuditAction.DELETE,
      summary: "Scheme and related records deleted", changes: { code: scheme.code, tasksDeleted: count },
    } });
    return null;
  }).catch(() => "Could not delete the scheme. Refresh the register and try again.");
  if (error) return error;
  revalidatePath("/");
  revalidatePath(`/schemes/${id}`);
  return "";
}

export async function deleteTask(schemeId: string, id: string, _state: string, form: FormData) {
  const user = await requireCurrentUser();
  if (!canEditVisibleScheme(user)) return "You do not have permission to delete tasks.";
  if (form.get("confirm") !== "on") return "Confirm task deletion first.";

  const error = await getPrisma().$transaction(async (tx) => {
    if (!(await lockEditableScheme(tx, user, schemeId))) return "This scheme is archived or outside your assignments.";
    const deleted = await tx.task.deleteMany({ where: { id, schemeId } });
    if (!deleted.count) return "This task is no longer available for this scheme.";
    await tx.auditLog.create({ data: {
      userId: user.id, entityType: "Task", entityId: id, action: AuditAction.DELETE,
      summary: "Task deleted", changes: { schemeId },
    } });
    return null;
  }).catch(() => "Could not delete the task. Refresh the task list before retrying.");
  if (error) return error;
  revalidatePath("/");
  revalidatePath(`/schemes/${schemeId}`);
  return "";
}

export async function saveTask(schemeId: string, id: string | null, _state: string, form: FormData) {
  const user = await requireCurrentUser();
  if (!canEditVisibleScheme(user)) return "You do not have permission to save tasks.";
  const parsed = taskInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return "Enter a task title and check the status, due date and description.";
  const result = await getPrisma().$transaction(async (tx) => {
    if (!(await lockEditableScheme(tx, user, schemeId))) return "This scheme is archived or outside your assignments.";
    const current = id && await tx.task.findFirst({ where: { id, schemeId }, select: { completedAt: true, assigneeId: true } });
    if (id && !current) return "This task is unavailable for this scheme.";
    const { assigneeId, status } = parsed.data;
    if (assigneeId && (!current || assigneeId !== current.assigneeId)) {
      const assignee = await tx.user.findFirst({ where: { id: assigneeId, ...eligibleAssignees(schemeId) }, select: { id: true } });
      if (!assignee) return "Choose an active assignee with access to this scheme.";
    }
    const data = { ...parsed.data, completedAt: status === TaskStatus.OK ? (current ? current.completedAt : null) ?? new Date() : null };
    const task = id
      ? await tx.task.update({ where: { id, schemeId }, data, select: { id: true, createdAt: true } })
      : await tx.task.create({ data: { ...data, schemeId, createdById: user.id }, select: { id: true, createdAt: true } });
    await tx.auditLog.create({ data: {
      userId: user.id, entityType: "Task", entityId: task.id,
      action: id ? AuditAction.UPDATE : AuditAction.CREATE,
      summary: id ? "Task updated" : "Task created", changes: { schemeId, status },
    } });
    // Match the task list's due date (nulls last), newest first, then ID ordering.
    const { dueDate } = data;
    const before = await tx.task.count({ where: {
      schemeId,
      OR: [
        { dueDate: dueDate ? { lt: dueDate } : { not: null } },
        { dueDate, createdAt: { gt: task.createdAt } },
        { dueDate, createdAt: task.createdAt, id: { lt: task.id } },
      ],
    } });
    return { id: task.id, page: Math.floor(before / taskPageSize) + 1 };
  }).catch(() => {
    console.error("Task transaction failed.");
    return "Could not save the task. Refresh the task list before retrying.";
  });
  if (typeof result === "string") return result;
  revalidatePath("/");
  revalidatePath(`/schemes/${schemeId}`);
  const notice = id ? "updated" : "added";
  redirect(`/schemes/${schemeId}?page=${result.page}&${notice}=${result.id}`);
}

export async function saveSchemeAssignments(id: string, _state: string, form: FormData) {
  const user = await requireCurrentUser();
  if (!canManagePortfolio(user)) return "You do not have permission to manage assignments.";
  const userIds = [...new Set(form.getAll("member").map(String))];
  if (userIds.length > 1000) return "Too many assignments were submitted.";
  const saved = await getPrisma().$transaction(async (tx) => {
    if (!(await lockEditableScheme(tx, user, id))) return false;
    const eligible = await tx.user.findMany({
      where: { id: { in: userIds }, isActive: true, role: { in: ["PROGRAM_MANAGER", "DATA_ENTRY"] } }, select: { id: true },
    });
    if (eligible.length !== userIds.length) return false;
    await tx.schemeMembership.deleteMany({ where: { schemeId: id, userId: { notIn: userIds } } });
    await tx.schemeMembership.createMany({ data: userIds.map((userId) => ({ schemeId: id, userId })), skipDuplicates: true });
    await tx.auditLog.create({ data: {
      userId: user.id, entityType: "Scheme", entityId: id, action: AuditAction.UPDATE,
      summary: "Scheme assignments updated", changes: { userIds },
    } });
    return true;
  });
  if (!saved) return "The scheme or one of the selected users is unavailable.";
  revalidatePath("/");
  redirect(`/schemes/${id}`);
}
