"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getPrisma } from "@/lib/prisma";
import { clearSession, createSession } from "@/lib/session";

const credentials = z.object({
  email: z.email().max(254),
  password: z.string().min(1).refine((value) => Buffer.byteLength(value, "utf8") <= 72),
});
const rejected = "Sign-in failed. Check your credentials or try again later.";
// Used to keep the verification work similar when an account cannot sign in.
const dummyHash = "$2b$12$1mZFBTTgK6Q44OPnvNGbw.8aKG9XCOxfu0xKTqUZ0fYWg92wOR7My";

export async function signIn(_state: string, form: FormData) {
  const result = credentials.safeParse({
    email: form.get("email")?.toString().trim().toLowerCase(),
    password: form.get("password"),
  });
  if (!result.success) return rejected;

  const startedAt = new Date();
  const prisma = getPrisma();
  const user = await prisma.user.findUnique({
    where: { email: result.data.email },
    select: { id: true, isActive: true, localLoginEnabled: true, passwordHash: true },
  });
  const enabled = user?.isActive && user.localLoginEnabled;
  let allowed = false;

  if (enabled) {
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

  const valid = await bcrypt.compare(result.data.password, enabled && allowed ? user.passwordHash : dummyHash);
  if (!enabled || !allowed || !valid) return rejected;

  await prisma.loginAttempt.deleteMany({ where: { userId: user.id } });
  await createSession(user.id, startedAt);
  redirect("/");
}

export async function signOut() {
  await clearSession();
  redirect("/sign-in");
}
