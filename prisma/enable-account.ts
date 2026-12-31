import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/password";
import { z } from "zod";

const db = new PrismaClient();

async function main() {
  const bootstrap = process.argv[2] === "--bootstrap";
  const email = z.email().parse((bootstrap ? process.env.ADMIN_EMAIL : process.argv[2])?.trim().toLowerCase());
  if (process.stdin.isTTY) throw new Error("Pass the new password through standard input without terminal echo.");
  const password = readFileSync(0, "utf8").replace(/\r?\n$/, "");
  if (password.trim().length < 15 || password.length > 256 || new Set(password).size < 5) throw new Error("Use a strong 15–256 character password.");
  const passwordHash = await hashPassword(password);
  await db.$transaction(async (tx) => {
    if (bootstrap) {
      await tx.$executeRaw`LOCK TABLE "User" IN SHARE ROW EXCLUSIVE MODE`;
      if (await tx.user.findFirst({ where: { role: "ADMIN", isActive: true, localLoginEnabled: true, emailVerifiedAt: { not: null } }, select: { id: true } })) {
        throw new Error("An administrator already exists.");
      }
      const user = await tx.user.create({
        data: { name: z.string().trim().min(1).max(120).parse(process.env.ADMIN_NAME),
          email, passwordHash, role: "ADMIN", localLoginEnabled: true, emailVerifiedAt: new Date() },
        select: { id: true },
      });
      await tx.auditLog.create({ data: { userId: user.id, entityType: "User", entityId: user.id, action: "CREATE", summary: "Initial administrator provisioned" } });
      return;
    }
    const user = await tx.user.findUnique({ where: { email }, select: { id: true, isActive: true } });
    if (!user?.isActive) throw new Error("No active account matches that email.");
    await tx.user.update({ where: { id: user.id }, data: { passwordHash, pendingRegistration: false, localLoginEnabled: true, emailVerifiedAt: new Date() } });
    await tx.emailJob.updateMany({ where: { userId: user.id, consumedAt: null }, data: { consumedAt: new Date(), nextAttempt: null } });
    await tx.authSession.deleteMany({ where: { userId: user.id } });
    await tx.loginAttempt.deleteMany({ where: { userId: user.id } });
    await tx.auditLog.create({ data: {
      entityType: "User", entityId: user.id, action: "UPDATE", summary: "Local sign-in enabled by operator",
    } });
  });
  console.log(bootstrap ? "Administrator created." : "Local sign-in enabled and sessions revoked.");
}

void main().catch(() => {
  console.error("Could not provision the account. Check input, eligibility and database access.");
  process.exitCode = 1;
}).finally(() => db.$disconnect());
