import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { DatabaseConfigError, getPrisma } from "@/lib/prisma";

const cookieName = "gov_schemes_session";
const sessionSeconds = 8 * 60 * 60;

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export const getCurrentUser = cache(async () => {
  const token = (await cookies()).get(cookieName)?.value;
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;

  const session = await getPrisma().authSession.findUnique({
    where: { tokenHash: hashToken(token) },
    select: {
      expiresAt: true,
      createdAt: true,
      user: { select: { id: true, name: true, role: true, isActive: true, localLoginEnabled: true, emailVerifiedAt: true, updatedAt: true } },
    },
  });

  if (!session?.user.isActive || !session.user.localLoginEnabled || !session.user.emailVerifiedAt || session.expiresAt <= new Date() || session.user.updatedAt > session.createdAt) {
    return null;
  }

  const { id, name, role } = session.user;
  return { id, name, role };
});

export async function requireCurrentUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  return user;
}

export async function createSession(userId: string, startedAt: Date) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + sessionSeconds * 1000);
  const jar = await cookies();
  await getPrisma().$transaction(async (tx) => {
    const priorToken = jar.get(cookieName)?.value;
    if (priorToken) await tx.authSession.deleteMany({ where: { tokenHash: hashToken(priorToken) } });
    await tx.authSession.deleteMany({ where: { userId, expiresAt: { lte: new Date() } } });
    await tx.authSession.create({ data: { tokenHash: hashToken(token), userId, expiresAt, createdAt: startedAt } });
  });
  jar.set(cookieName, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSession() {
  const jar = await cookies();
  const token = jar.get(cookieName)?.value;
  if (token) {
    try {
      await getPrisma().authSession.deleteMany({ where: { tokenHash: hashToken(token) } });
    } catch (error) {
      if (error instanceof DatabaseConfigError) {
        console.error(error.message);
      } else {
        throw error;
      }
    }
  }
  jar.delete(cookieName);
}
