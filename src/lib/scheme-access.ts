import { UserRole, type Prisma } from "@prisma/client";
import type { requireCurrentUser } from "@/lib/session";

type User = Awaited<ReturnType<typeof requireCurrentUser>>;

export function visibleSchemes(user: User): Prisma.SchemeWhereInput {
  if (user.role === UserRole.ADMIN || user.role === UserRole.EXECUTIVE) return {};
  return { memberships: { some: { userId: user.id } } };
}

export function canManagePortfolio(user: User) {
  return user.role === UserRole.ADMIN;
}

export function canEditVisibleScheme(user: User) {
  return canManagePortfolio(user) || user.role === UserRole.PROGRAM_MANAGER;
}

export function eligibleAssignees(schemeId: string): Prisma.UserWhereInput {
  return {
    isActive: true,
    OR: [
      { role: UserRole.ADMIN },
      { role: { in: [UserRole.PROGRAM_MANAGER, UserRole.DATA_ENTRY] }, schemeMemberships: { some: { schemeId } } },
    ],
  };
}
