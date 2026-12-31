"use server";

import { scheduleDelivery } from "@/lib/email/schedule";
import { AuditAction, Prisma, TaskStatus } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { notify } from "@/lib/email/tokens";
import { getPrisma } from "@/lib/prisma";
import { schemeInput, taskInput, taskPageSize } from "@/lib/monitoring";
import { canEditVisibleScheme, canManagePortfolio, editableSubmission, eligibleAssignees, visibleSchemes, visibleTasks } from "@/lib/scheme-access";
import { requireCurrentUser } from "@/lib/session";

type Actor = Awaited<ReturnType<typeof requireCurrentUser>>;

async function lockEditableScheme(tx: Prisma.TransactionClient, user: Actor, schemeId: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Scheme" WHERE "id" = ${schemeId} AND NOT "isArchived" FOR UPDATE
  `;
  if (!rows.length) return null;
  return tx.scheme.findFirst({ where: { id: schemeId, ...visibleSchemes(user) }, select: { id: true, ownerId: true, status: true, feedback: true, isArchived: true } });
}

export async function saveScheme(id: string | null, _state: string, form: FormData) {
  const user = await requireCurrentUser();
  if (!id || !canManagePortfolio(user)) form.set("status", "ONGOING");
  const parsed = schemeInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    return parsed.error.issues.find((issue) => issue.path.length === 0)?.message
      ?? "Check the scheme details and enter the approved cost with up to two decimal places.";
  }

  let schemeId: string | null;
  try {
    schemeId = await getPrisma().$transaction(async (tx) => {
      const admin = canManagePortfolio(user);
      const current = id ? await lockEditableScheme(tx, user, id) : null;
      if (id && (!current || !editableSubmission(user, current))) return null;
      const { status, feedback, ...fields } = parsed.data;
      const submission = { submittedAt: status === "SUBMITTED" || !admin ? new Date() : undefined };
      const data = { ...fields, ...submission, status, feedback: admin ? feedback : undefined };
      const scheme = id
        ? await tx.scheme.update({ where: { id }, data, select: { id: true } })
        : await tx.scheme.create({ data: { ...data, ownerId: user.id }, select: { id: true } });
      if (admin && current?.ownerId && (current.status !== status || current.feedback !== feedback)) {
        await notify(tx, current.ownerId, "SCHEME", fields.code + " · " + (status === "ONGOING" ? "In Progress" : status.replaceAll("_", " ")) + (feedback ? " · " + feedback : ""));
      }
      await tx.auditLog.create({ data: {
        userId: user.id, entityType: "Scheme", entityId: scheme.id,
        action: id ? AuditAction.UPDATE : AuditAction.CREATE,
        summary: id ? "Scheme details updated" : "Scheme created", changes: { status, previousStatus: current?.status ?? null },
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
  if (user.role === "ADMIN" && id) scheduleDelivery();
  redirect(`/schemes/${schemeId}`);
}

export async function deleteScheme(id: string, expectedTasks: number, _state: string, form: FormData) {
  const user = await requireCurrentUser();
  if (!canManagePortfolio(user)) return "Only administrators can delete schemes.";
  if (form.get("confirm") !== "on") return "Confirm scheme deletion first.";

  const error = await getPrisma().$transaction(async (tx) => {
    if (!(await lockEditableScheme(tx, user, id))) return "This scheme is archived or unavailable.";
    if (await tx.document.count({ where: { schemeId: id } })) return "Schemes with supporting records cannot be deleted.";
    const count = await tx.task.count({ where: { schemeId: id } });
    if (count !== expectedTasks) return "The task count changed. Refresh the list and review the scheme again.";

    if (await tx.scheme.findFirst({ where: { id, OR: [
      { pendingActivities: { some: {} } }, { approvals: { some: {} } }, { procurements: { some: {} } },
      { milestones: { some: {} } }, { financialEntries: { some: {} } },
    ] }, select: { id: true } })) return "Schemes with supporting records cannot be deleted.";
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
    if (await tx.document.count({ where: { schemeId, taskId: id } })) return "Tasks with attachments must be retained.";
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
  if (!canEditVisibleScheme(user)) {
    if (id !== null) return "You do not have permission to edit tasks.";
    form.set("assigneeId", user.id);
    form.delete("feedback");
  }
  const parsed = taskInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return "Enter a task title and check the status, due date and description.";
  const result = await getPrisma().$transaction(async (tx) => {
    if (!(await lockEditableScheme(tx, user, schemeId))) return "This scheme is archived or outside your assignments.";
    const current = id && await tx.task.findFirst({ where: { id, schemeId }, select: { completedAt: true, assigneeId: true, feedback: true } });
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
    if (assigneeId && current && current.assigneeId === assigneeId && data.feedback && data.feedback !== current.feedback) {
      await tx.notification.create({ data: { userId: assigneeId, message: data.title + " · " + data.feedback } });
    }
    if (assigneeId && assigneeId !== user.id && (!current || current.assigneeId !== assigneeId)) {
      await notify(tx, assigneeId, "TASK", data.title + (data.dueDate ? " · Due " + data.dueDate.toISOString().slice(0, 10) : ""));
    }
    await tx.auditLog.create({ data: {
      userId: user.id, entityType: "Task", entityId: task.id,
      action: id ? AuditAction.UPDATE : AuditAction.CREATE,
      summary: id ? "Task updated" : "Task created", changes: { schemeId, status, assigneeId, priority: data.priority },
    } });
    // Match the task list's due date (nulls last), newest first, then ID ordering.
    const { dueDate } = data;
    const before = await tx.task.count({ where: {
      schemeId, ...visibleTasks(user),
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
  if (parsed.data.assigneeId && parsed.data.assigneeId !== user.id) scheduleDelivery();
  const notice = id ? "updated" : "added";
  redirect(`/schemes/${schemeId}?page=${result.page}&${notice}=${result.id}`);
}

export async function saveSchemeAssignments(id: string, _state: string, form: FormData) {
  const user = await requireCurrentUser();
  if (!canManagePortfolio(user)) return "You do not have permission to manage assignments.";
  const userIds = [...new Set(form.getAll("member").map(String))];
  const shown = form.getAll("shown").map(String);
  if (userIds.length > 100 || shown.length > 100) return "Too many assignments were submitted.";
  const saved = await getPrisma().$transaction(async (tx) => {
    if (!(await lockEditableScheme(tx, user, id))) return false;
    const eligible = await tx.user.findMany({
      where: { id: { in: userIds }, isActive: true, emailVerifiedAt: { not: null }, role: "USER" }, select: { id: true },
    });
    if (eligible.length !== userIds.length) return false;
    const removed = await tx.schemeMembership.findMany({ where: { schemeId: id, userId: { in: shown, notIn: userIds } }, select: { userId: true } });
    if (removed.length) await tx.task.updateMany({
      where: { schemeId: id, assigneeId: { in: removed.map(member => member.userId) } }, data: { assigneeId: null },
    });
    await tx.schemeMembership.deleteMany({ where: { schemeId: id, userId: { in: shown, notIn: userIds } } });
    const previous = await tx.schemeMembership.findMany({ where: { schemeId: id, userId: { in: userIds } }, select: { userId: true } });
    const unchanged = new Set(previous.map(row => row.userId));
    const added = userIds.filter(member => !unchanged.has(member));
    if (added.length) {
      await tx.schemeMembership.createMany({ data: added.map(userId => ({ schemeId: id, userId })), skipDuplicates: true });
      const scheme = await tx.scheme.findUniqueOrThrow({ where: { id }, select: { code: true } });
      await tx.notification.createMany({ data: added.map(userId => ({ userId, message: "You have been assigned scheme " + scheme.code })) });
    }
    await tx.auditLog.create({ data: {
      userId: user.id, entityType: "Scheme", entityId: id, action: AuditAction.UPDATE,
      summary: "Scheme assignments updated", changes: { added, removed: removed.map(entry => entry.userId) },
    } });
    return true;
  });
  if (!saved) return "The scheme or one of the selected users is unavailable.";
  revalidatePath("/");
  redirect(`/schemes/${id}`);
}


export async function updateProgress(id: string, _state: string, form: FormData) {
  const user = await requireCurrentUser();
  const status = form.get("status");
  if (status !== "OK" && status !== "PENDING" && status !== "IN_PROGRESS") return "Choose a valid progress state.";
  const saved = await getPrisma().$transaction(async tx => {
    const task = await tx.task.findFirst({ where: { id, assigneeId: user.id }, select: { schemeId: true } });
    if (!task || !await lockEditableScheme(tx, user, task.schemeId)) return false;
    const result = await tx.task.updateMany({
      where: { id, schemeId: task.schemeId, assigneeId: user.id, status: { not: status } },
      data: { status, completedAt: status === "OK" ? new Date() : null },
    });
    if (!result.count) return false;
    await tx.auditLog.create({ data: { userId: user.id, entityType: "Task", entityId: id,
      action: "UPDATE", summary: "Task progress updated", changes: { status } } });
    return true;
  });
  if (!saved) return "Task unavailable or status already saved.";
  revalidatePath("/tasks");
  revalidatePath("/schemes/[id]", "page");
  return "";
}
