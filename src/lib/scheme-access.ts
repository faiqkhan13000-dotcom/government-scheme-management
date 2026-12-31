import { UserRole, type Prisma } from "@prisma/client";
import type { requireCurrentUser } from "@/lib/session";

type User = Awaited<ReturnType<typeof requireCurrentUser>>;

export function visibleSchemes(user: User): Prisma.SchemeWhereInput {
  if (user.role === "ADMIN") return {};
  return { OR: [
    { ownerId: user.id },
    { memberships: { some: { userId: user.id } }, NOT: { AND: [{ ownerId: { not: null } }, { status: "DRAFT" }] } },
  ] };
}

export function canManagePortfolio(user: User) {
  return user.role === UserRole.ADMIN;
}

export function canEditVisibleScheme(user: User) {
  return canManagePortfolio(user);
}

export function eligibleAssignees(schemeId: string): Prisma.UserWhereInput {
  return {
    isActive: true, emailVerifiedAt: { not: null },
    OR: [
      { role: "ADMIN" },
      { ownedSchemes: { some: { id: schemeId } } },
      { schemeMemberships: { some: { schemeId } } },
    ],
  };
}

export function visibleDocuments(user: User): Prisma.DocumentWhereInput {
  return {
    deletedAt: null,
    ...(user.role === "ADMIN" ? {} : { uploadedById: user.id, scheme: visibleSchemes(user) }),
  };
}

export function visibleTasks(user: User): Prisma.TaskWhereInput {
  return user.role === "ADMIN" ? {} : { assigneeId: user.id, scheme: visibleSchemes(user) };
}

export function editableSubmission(user: User, scheme: { ownerId: string | null; status: string; isArchived: boolean }) {
  return !scheme.isArchived && (user.role === "ADMIN" ||
    (scheme.ownerId === user.id && ["DRAFT", "REJECTED"].includes(scheme.status)));
}
