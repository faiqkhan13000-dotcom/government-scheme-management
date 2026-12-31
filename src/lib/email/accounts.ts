import { randomBytes, timingSafeEqual } from "node:crypto";
import { hashPassword } from "@/lib/password";
import { z } from "zod";
import { getPrisma } from "@/lib/prisma";
import { address } from "./config";
import { digest, issue, revokeLinks, newJob, codeHash } from "./tokens";

const password = z.string().min(15).max(256).refine(value => Array.from(value.trim()).length >= 15 && new Set(value).size >= 5);

// This value cannot authenticate with bcrypt. Only self-service registrations use it.
const pendingSignup = "!pending-signup";
const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const challenge = token;
export const requestInput = z.discriminatedUnion("flow", [
  z.object({
    flow: z.literal("signup"), email: address, password,
    name: z.string().trim().min(1).max(120).regex(/^[^\p{C}<>]+$/u),
  }),
  z.object({ flow: z.literal("otp"), email: address, challenge, code: z.string().regex(/^\d{6}$/) }),
  z.object({ flow: z.literal("resend-otp"), email: address, challenge }),
  z.object({ flow: z.literal("forgot-password"), email: address }),
  z.object({ flow: z.literal("resend-verification"), email: address }),
  z.object({ flow: z.literal("verify"), token }),
  z.object({ flow: z.literal("register"), token, password }),
  z.object({ flow: z.literal("reset-password"), token, password }),
]);
type Input = z.infer<typeof requestInput>;

export const generic = "If your account is eligible, you’ll receive an email shortly. Check your inbox and spam folder.";
export const invalid = "This link is invalid, expired or already used.";
export const unavailable = "The service is temporarily unavailable. Please try again later.";

// Atomic, shared limits across server instances. Store no addresses or IPs in the counters.
async function allow(scope: string, max: number, seconds: number) {
  const key = digest(scope);
  const rows = await getPrisma().$queryRaw<{ attempts: number }[]>`
    INSERT INTO "EmailLimit" ("key", "startsAt") VALUES (${key}, NOW() AT TIME ZONE 'UTC')
    ON CONFLICT ("key") DO UPDATE SET
      "attempts" = CASE WHEN "EmailLimit"."startsAt" <= EXCLUDED."startsAt" - make_interval(secs => ${seconds}::int)
        THEN 1 ELSE "EmailLimit"."attempts" + 1 END,
      "startsAt" = CASE WHEN "EmailLimit"."startsAt" <= EXCLUDED."startsAt" - make_interval(secs => ${seconds}::int)
        THEN EXCLUDED."startsAt" ELSE "EmailLimit"."startsAt" END
    WHERE "EmailLimit"."attempts" < ${max}
      OR "EmailLimit"."startsAt" <= EXCLUDED."startsAt" - make_interval(secs => ${seconds}::int)
    RETURNING "attempts"
  `;
  return rows.length === 1;
}

export async function invite(email: string, name: string) {
  const db = getPrisma();
  if (!await allow("invite:" + email, 1, 60)) throw new Error("Please wait before inviting again");
  const passwordHash = await hashPassword(crypto.randomUUID());
  await db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE email = ${email} FOR UPDATE`;
    const candidate = await tx.user.findUnique({ where: { email } });
    if (candidate && (candidate.pendingRegistration || !candidate.isActive || candidate.localLoginEnabled)) throw new Error("Account unavailable");
    const user = candidate ?? await tx.user.create({ data: { email, name, passwordHash } });
    await revokeLinks(tx, user.id);
    await issue(tx, user, "INVITE");
  });
}

type Registration = Extract<Input, { flow: "signup" | "resend-otp" }>;

async function register(input: Registration) {
  const { email } = input;
  const challenge = input.flow === "signup" ? randomBytes(32).toString("base64url") : input.challenge;
  const response = { status: 200, queued: false, message: "If eligible, check your inbox and spam folder for the latest code.", challenge };
  const scope = "otp:" + email;
  if (!await allow(scope + ":minute", 1, 60) || !await allow(scope, 3, 3600)) return response;
  const passwordHash = input.flow === "signup" ? await hashPassword(input.password) : undefined;
  response.queued = await getPrisma().$transaction(async tx => {
    if (input.flow === "signup" && passwordHash) {
      await tx.user.createMany({
        data: [{ email, name: input.name, role: "USER", passwordHash, pendingRegistration: true }],
        skipDuplicates: true,
      });
    }
    await tx.$queryRaw`SELECT id FROM "User" WHERE email = ${email} FOR UPDATE`;
    const user = await tx.user.findFirst({
      where: { email, isActive: true, role: "USER",
        // Pending link registrations from before OTP have no chosen password or private assignments.
        OR: [{ pendingRegistration: true }, { passwordHash: pendingSignup, ownedSchemes: { none: {} }, assignedTasks: { none: {} }, documents: { none: {} } }],
        localLoginEnabled: false, emailVerifiedAt: null, schemeMemberships: { none: {} } },
      select: { id: true, email: true },
    });
    if (!user) return false;
    const challengeHash = digest(challenge);
    if (input.flow === "resend-otp") {
      const prior = await tx.emailJob.findFirst({ where: { userId: user.id, kind: "OTP", challengeHash, consumedAt: null } });
      if (!prior) return false;
    } else {
      await tx.user.update({ where: { id: user.id }, data: { name: input.name, passwordHash, pendingRegistration: true } });
    }
    await revokeLinks(tx, user.id);
    await tx.emailJob.create({ data: { ...newJob(user, "OTP"), challengeHash } });
    return true;
  });
  return response;
}

async function verifyCode(input: Extract<Input, { flow: "otp" }>) {
  const failure = { status: 400, message: "Invalid or expired code. Request another code if needed." };
  if (!await allow("check:" + input.email, 15, 3600)) return failure;
  const verified = await getPrisma().$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE email = ${input.email} FOR UPDATE`;
    const user = await tx.user.findFirst({
      where: { email: input.email, role: "USER", pendingRegistration: true, isActive: true,
        emailVerifiedAt: null, localLoginEnabled: false },
      select: { id: true, email: true },
    });
    if (!user) return;
    const job = await tx.emailJob.findFirst({
      where: { userId: user.id, kind: "OTP", consumedAt: null, failedChecks: { lt: 5 },
        challengeHash: digest(input.challenge), expiresAt: { gt: new Date() }, addressHash: digest(input.email) },
    });
    if (!job) return;
    if (!job.tokenHash || !timingSafeEqual(Buffer.from(job.tokenHash), Buffer.from(codeHash(job.id, input.code)))) {
      await tx.emailJob.update({ where: { id: job.id }, data: { failedChecks: { increment: 1 } } });
      return;
    }
    await revokeLinks(tx, user.id);
    const activated = await tx.user.update({ where: { id: user.id }, select: { id: true, updatedAt: true }, data: {
      pendingRegistration: false, localLoginEnabled: true, emailVerifiedAt: new Date(),
    } });
    await issue(tx, user, "WELCOME");
    await tx.auditLog.create({ data: {
      userId: user.id, entityType: "User", entityId: user.id, action: "CREATE", summary: "Registration verified",
    } });
    return activated;
  });
  return verified ? { status: 200, queued: true, message: "Email verified.", userId: verified.id, startedAt: verified.updatedAt } : failure;
}

async function requestLink(input: Extract<Input, { flow: "forgot-password" | "resend-verification" }>) {
  const { email, flow } = input;
  const reset = flow === "forgot-password";
  const scope = flow + ":" + email;
  if (!await allow(scope + ":minute", 1, 60) || !await allow(scope, 3, 3600)) return false;
  return getPrisma().$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE email = ${email} FOR UPDATE`;
    const user = await tx.user.findUnique({ where: { email } });
    if (!user?.isActive || !user.localLoginEnabled || Boolean(user.emailVerifiedAt) !== reset) return false;
    await revokeLinks(tx, user.id);
    await issue(tx, user, reset ? "RESET" : "RESEND");
    return true;
  });
}

async function consume(input: Extract<Input, { token: string }>) {
  const db = getPrisma();
  const job = await db.emailJob.findUnique({ where: { tokenHash: digest(input.token) } });
  if (!job || job.consumedAt || !job.expiresAt || job.expiresAt <= new Date()) return invalid;
  const registering = input.flow === "register";
  const resetting = input.flow === "reset-password";
  const permitted = {
    register: ["INVITE"],
    "reset-password": ["RESET"],
    verify: ["VERIFY", "RESEND"],
  };
  if (!permitted[input.flow].includes(job.kind)) return invalid;
  const passwordHash = "password" in input ? await hashPassword(input.password) : undefined;

  return db.$transaction(async tx => {
    // Serialize token redemption, including distinct links issued to the same user.
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${job.userId} FOR UPDATE`;
    const user = await tx.user.findUnique({ where: { id: job.userId } });
    // Only invitations enable local login. Only verified accounts can redeem reset links.
    if (!user?.isActive || user.pendingRegistration || digest(user.email) !== job.addressHash ||
        user.localLoginEnabled === registering || job.kind === "OTP" || Boolean(user.emailVerifiedAt) !== resetting) return invalid;
    if (registering && user.passwordHash === pendingSignup && user.role !== "USER") return invalid;
    const claimed = await tx.emailJob.updateMany({
      where: { id: job.id, consumedAt: null, expiresAt: { gt: new Date() } },
      data: { consumedAt: new Date(), nextAttempt: null },
    });
    if (!claimed.count) return invalid;
    await revokeLinks(tx, user.id);
    if (input.flow === "verify") {
      await tx.user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date() } });
      return "Email verified. You can now sign in.";
    }

    // The one-time setup link proves inbox ownership before the user chooses a password.
    const selfSignup = registering && user.passwordHash === pendingSignup;
    await tx.user.update({
      where: { id: user.id },
      data: { passwordHash, pendingRegistration: false, localLoginEnabled: true, emailVerifiedAt: selfSignup ? new Date() : undefined },
    });
    await tx.authSession.deleteMany({ where: { userId: user.id } });
    await tx.loginAttempt.deleteMany({ where: { userId: user.id } });
    if (registering) {
      await issue(tx, user, "WELCOME");
      if (selfSignup) return "Your email is verified and your account is ready. Sign in to open My Dashboard.";
      await issue(tx, user, "VERIFY");
      return "Registration complete. Open the verification email to activate sign-in.";
    }
    await tx.auditLog.create({ data: { userId: user.id, entityType: "User", entityId: user.id,
      action: "UPDATE", summary: "Password reset and sessions revoked" } });
    await issue(tx, user, "CHANGED");
    return "Password changed. Sign in with your new password.";
  });
}

export async function accountRequest(data: unknown, source: string) {
  if (!await allow("source:" + source, source === "shared" && process.env.NODE_ENV === "production" ? 120 : 30, 60)) return { status: 429, message: "Too many requests. Try again in a minute." };
  const parsed = requestInput.safeParse(data);
  if (!parsed.success) {
    const weak = parsed.error.issues.some(issue => issue.path.includes("password"));
    return { status: 400, message: weak ? "Use 15–256 characters with at least five distinct characters." : "Check your email address, code or link." };
  }
  const input = parsed.data;
  if (input.flow === "signup" || input.flow === "resend-otp") return register(input);
  if (input.flow === "otp") return verifyCode(input);
  if ("email" in input) return { status: 200, message: generic, queued: await requestLink(input) };
  const message = await consume(input);
  return { status: message === invalid ? 400 : 200, message, queued: message !== invalid && input.flow !== "verify" };
}
