import { createHash, createHmac, randomBytes } from "node:crypto";
import type { MailKind, Prisma } from "@prisma/client";

const lifetimes = { INVITE: 1440, VERIFY: 1440, RESEND: 1440, RESET: 30 };
export type Recipient = { id: string; email: string };

export function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function emailTokenSecret() {
  const key = process.env.EMAIL_TOKEN_SECRET;
  if (!key || key.trim().length < 32 || (process.env.NODE_ENV === "production" &&
      (/^(test-only|local-test|change-me)/i.test(key) || key === process.env.CRON_SECRET || new Set(key).size < 8))) {
    throw new Error("Invalid email token secret");
  }
  return key;
}

// The worker can reconstruct a committed link on retry without persisting the bearer token.
export function tokenFor(id: string, kind: MailKind) {
  const key = emailTokenSecret();
  return createHmac("sha256", key).update(kind + ":" + id).digest("base64url");
}

export function newJob(user: Recipient, kind: MailKind, now = new Date()) {
  const id = randomBytes(32).toString("hex");
  const minutes = kind === "OTP" ? 5 : Object.hasOwn(lifetimes, kind) ? lifetimes[kind as keyof typeof lifetimes] : 0;
  return {
    id, kind, userId: user.id, createdAt: now, nextAttempt: now, addressHash: digest(user.email),
    tokenHash: kind === "OTP" ? codeHash(id, otpFor(id)) : minutes ? digest(tokenFor(id, kind)) : null,
    expiresAt: minutes ? new Date(now.getTime() + minutes * 60000) : null,
  };
}

export async function issue(tx: Prisma.TransactionClient, user: Recipient, kind: MailKind) {
  await tx.emailJob.create({ data: newJob(user, kind) });
}

export async function revokeLinks(tx: Prisma.TransactionClient, userId: string) {
  await tx.emailJob.updateMany({
    where: { userId, tokenHash: { not: null }, consumedAt: null },
    data: { consumedAt: new Date(), nextAttempt: null },
  });
}

// The code is derived from a fresh 256-bit job identifier and a server-only key.
// This lets a worker retry without persisting a recoverable plaintext code.
export function otpFor(id: string) {
  const bits = Buffer.from(tokenFor(id, "OTP"), "base64url").readUIntBE(0, 6);
  return String(bits % 1000000).padStart(6, "0");
}

export function codeHash(id: string, code: string) {
  return digest("verify:" + tokenFor(id, "OTP") + ":" + code);
}

export async function notify(tx: Prisma.TransactionClient, recipientId: string, kind: "TASK" | "SCHEME" | "REVIEW", message: string) {
  const recipient = await tx.user.findFirst({
    where: { id: recipientId, isActive: true, emailVerifiedAt: { not: null } }, select: { id: true, email: true },
  });
  if (!recipient) return;
  await tx.notification.create({ data: { userId: recipientId, message } });
  await tx.emailJob.create({ data: { ...newJob(recipient, kind), notice: message } });
}
