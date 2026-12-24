import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { z } from "zod";

const db = new PrismaClient();

async function main() {
  const email = z.email().parse(process.argv[2]?.trim().toLowerCase());
  if (process.stdin.isTTY) throw new Error("Pass the new password through standard input without terminal echo.");
  const password = readFileSync(0, "utf8").replace(/\r?\n$/, "");
  if (password.length < 15 || Buffer.byteLength(password, "utf8") > 72) {
    throw new Error("Use a password of at least 15 characters and at most 72 UTF-8 bytes.");
  }
  const passwordHash = await bcrypt.hash(password, 12);
  await db.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { email }, select: { id: true, isActive: true } });
    if (!user?.isActive) throw new Error("No active account matches that email.");
    await tx.user.update({ where: { id: user.id }, data: { passwordHash, localLoginEnabled: true } });
    await tx.authSession.deleteMany({ where: { userId: user.id } });
    await tx.loginAttempt.deleteMany({ where: { userId: user.id } });
    await tx.auditLog.create({ data: {
      entityType: "User", entityId: user.id, action: "UPDATE", summary: "Local sign-in enabled by operator",
    } });
  });
  console.log("Local sign-in enabled. Previous sessions were revoked.");
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Could not enable the account.");
  process.exitCode = 1;
}).finally(() => db.$disconnect());
