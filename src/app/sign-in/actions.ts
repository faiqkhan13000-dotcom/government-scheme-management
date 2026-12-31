"use server";

import { verifyPassword } from "@/lib/password";
import { redirect } from "next/navigation";
import { z } from "zod";
import { DatabaseConfigError, getPrisma } from "@/lib/prisma";
import { clearSession, createSession } from "@/lib/session";

const credentials = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(4096),
});
const rejected = "Sign-in failed. Check your credentials or try again later.";
const unavailable = "Sign-in is temporarily unavailable. Please try again later or contact the administrator.";
// Used to keep the verification work similar when an account cannot sign in.
const dummyHash = "$2b$12$1mZFBTTgK6Q44OPnvNGbw.8aKG9XCOxfu0xKTqUZ0fYWg92wOR7My";

export async function signIn(_state: string, form: FormData) {
  const result = credentials.safeParse({
    email: form.get("email")?.toString().trim().toLowerCase(),
    password: form.get("password"),
  });
  if (!result.success) return rejected;

  const startedAt = new Date();
  let prisma: ReturnType<typeof getPrisma>;
  let user: { role: string; id: string; isActive: boolean; localLoginEnabled: boolean; emailVerifiedAt: Date | null; passwordHash: string } | null;
  let allowed = false;

  try {
    prisma = getPrisma();
    user = await prisma.user.findUnique({
      where: { email: result.data.email },
      select: { id: true, role: true, isActive: true, localLoginEnabled: true, emailVerifiedAt: true, passwordHash: true },
    });

    if (user?.isActive && user.localLoginEnabled && user.emailVerifiedAt) {
      const attempts = await prisma.$queryRaw<{ attempts: number }[]>`
        INSERT INTO "LoginAttempt" ("userId", "windowStarts", "attempts")
        VALUES (${user.id}, CURRENT_TIMESTAMP, 1)
        ON CONFLICT ("userId") DO UPDATE SET
          "attempts" = CASE WHEN "LoginAttempt"."windowStarts" <= CURRENT_TIMESTAMP - INTERVAL '15 minutes'
            THEN 1 ELSE "LoginAttempt"."attempts" + 1 END,
          "windowStarts" = CASE WHEN "LoginAttempt"."windowStarts" <= CURRENT_TIMESTAMP - INTERVAL '15 minutes'
            THEN CURRENT_TIMESTAMP ELSE "LoginAttempt"."windowStarts" END
        WHERE "LoginAttempt"."attempts" < 5
          OR "LoginAttempt"."windowStarts" <= CURRENT_TIMESTAMP - INTERVAL '15 minutes'
        RETURNING "attempts"
      `;
      allowed = attempts.length > 0;
    }
  } catch (error) {
    console.error(
      error instanceof DatabaseConfigError
        ? error.message
        : "Sign-in database query failed."
    );
    return unavailable;
  }

  const enabled = Boolean(user?.isActive && user.localLoginEnabled && user.emailVerifiedAt);
  const valid = await verifyPassword(result.data.password, enabled && allowed && user ? user.passwordHash : dummyHash);
  if (!enabled || !allowed || !valid || !user) return rejected;

  try {
    await prisma.loginAttempt.deleteMany({ where: { userId: user.id } });
    await createSession(user.id, startedAt);
  } catch (error) {
    console.error(
      error instanceof DatabaseConfigError
        ? error.message
        : "Sign-in session creation failed."
    );
    return unavailable;
  }

  redirect(user.role === "ADMIN" ? "/admin" : "/dashboard");
}

export async function signOut() {
  await clearSession();
  redirect("/sign-in");
}
