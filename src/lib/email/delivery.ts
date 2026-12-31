import type { EmailJob } from "@prisma/client";
import { Resend } from "resend";
import { getPrisma } from "@/lib/prisma";
import { address, sendingConfig } from "./config";
import { renderEmail } from "./templates";
import { digest, tokenFor, otpFor, codeHash, emailTokenSecret } from "./tokens";

const routes = { INVITE: "register", VERIFY: "verify", RESEND: "verify", RESET: "reset-password" };

export function destination(job: EmailJob, origin: string) {
  if (!Object.hasOwn(routes, job.kind)) return origin + "/";
  const token = tokenFor(job.id, job.kind);
  if (digest(token) !== job.tokenHash) throw new Error("Invalid token configuration");
  return origin + "/account/" + routes[job.kind as keyof typeof routes] + "#" + token;
}

// Use a database clock so concurrent cron and post-response workers share one budget.
// startsAt holds the next free slot for this reserved key. No open transaction during I/O.
const providerSlot = "resend:next-send";

async function reserveSlot() {
  const changed = await getPrisma().$executeRaw`
    INSERT INTO "EmailLimit" ("key", "startsAt")
    VALUES (${providerSlot}, (clock_timestamp() AT TIME ZONE 'UTC') + interval '550 milliseconds')
    ON CONFLICT ("key") DO UPDATE SET "startsAt" = EXCLUDED."startsAt"
    WHERE "EmailLimit"."startsAt" <= clock_timestamp() AT TIME ZONE 'UTC'
  `;
  return changed === 1;
}

export async function deliverOne() {
  const db = getPrisma();
  const now = new Date();
  // Commit the lease before making any network call. A crashed worker leaves a retryable job.
  const pending = await db.emailJob.findFirst({
    where: { nextAttempt: { lte: now } },
    orderBy: [{ expiresAt: { sort: "asc", nulls: "last" } }, { nextAttempt: "asc" }, { createdAt: "asc" }, { id: "asc" }],
  });
  if (!pending) return false;
  const cfg = sendingConfig();
  if (pending.tokenHash) emailTokenSecret();
  if (!await reserveSlot()) {
    // A long Retry-After should end cron immediately instead of polling for 40s.
    const slot = await db.emailLimit.findUnique({ where: { key: providerSlot }, select: { startsAt: true } });
    return slot && slot.startsAt.getTime() > Date.now() + 1000 ? false : "busy" as const;
  }
  const lease = await db.emailJob.updateMany({
    where: { id: pending.id, attempts: pending.attempts, nextAttempt: { lte: now } },
    data: { attempts: { increment: 1 }, nextAttempt: new Date(now.getTime() + 60000) },
  });
  if (!lease.count) return "busy" as const;
  const job = { ...pending, attempts: pending.attempts + 1 };
  const where = { id: job.id, attempts: job.attempts, nextAttempt: { not: null } };
  const user = await db.user.findUnique({
    where: { id: job.userId }, select: { isActive: true, email: true, name: true },
  });
  let failure: string | null = null;
  let retry = false;
  let wait = Math.min(3600, 60 * 2 ** (job.attempts - 1)) + Math.floor(Math.random() * 20);
  let providerId: string | null = null;
  if (!user?.isActive || !address.safeParse(user.email).success || digest(user.email) !== job.addressHash ||
      job.consumedAt || (job.expiresAt && job.expiresAt.getTime() <= Date.now()) ||
      job.createdAt.getTime() < now.getTime() - 23 * 3600000 || job.attempts > 8) {
    failure = "cancelled";
  } else {
    try {
      const code = job.kind === "OTP" ? otpFor(job.id) : null;
      if (code && codeHash(job.id, code) !== job.tokenHash) throw new Error("Invalid OTP configuration");
      const message = renderEmail(job.kind, user.name, destination(job, cfg.origin), code ?? job.notice);
      const response = await new Resend(cfg.key).emails.send({
        from: cfg.from, to: [user.email], ...message,
      }, { idempotencyKey: "scheme/" + job.id, signal: AbortSignal.timeout(8000) });
      if (response.error || !response.data?.id) {
        const status = response.error?.statusCode ?? (response.error?.name === "rate_limit_exceeded" ? 429 : null);
        failure = status ? "http_" + status : "transport";
        retry = !status || [408, 425, 429].includes(status) || status >= 500 ||
          (status === 409 && response.error?.name === "concurrent_idempotent_requests");
        const delay = Number(response.headers?.["retry-after"]);
        if (Number.isFinite(delay)) wait = Math.max(wait, Math.min(delay, 86400));
        if (status === 429) {
          const seconds = Number.isFinite(delay) ? Math.max(1, Math.min(delay, 86400)) : 1;
          await db.emailLimit.updateMany({
            where: { key: providerSlot, startsAt: { lt: new Date(Date.now() + seconds * 1000) } },
            data: { startsAt: new Date(Date.now() + seconds * 1000) },
          });
        }
      } else {
        providerId = response.data.id;
      }
    } catch {
      failure = "provider_or_configuration";
      retry = true;
    }
  }
  const retryAt = Date.now() + wait * 1000;
  const deadline = Math.min(job.expiresAt?.getTime() ?? Infinity, job.createdAt.getTime() + 23 * 3600000);
  const nextAttempt = retry && job.attempts < 8 && retryAt < deadline ? new Date(retryAt) : null;
  await db.emailJob.updateMany({ where, data: {
    nextAttempt, failure, providerId, acceptedAt: providerId ? new Date() : null,
  } });
  console.info("Email job", { kind: job.kind, attempt: job.attempts, status: providerId ? "accepted" : nextAttempt ? "retry" : "stopped", failure });
  return true;
}

export async function drain(limit = 20) {
  const started = Date.now();
  let processed = 0;
  // Bound each invocation, including workers competing for the same delivery slot.
  const budget = limit >= 20 ? 40000 : 10000;
  while (processed < limit && Date.now() - started < budget) {
    const result = await deliverOne();
    if (!result) break;
    if (result === true) processed++;
    if (processed >= limit || (result === "busy" && limit < 20)) break;
    await new Promise(resolve => setTimeout(resolve, 550));
  }
  const db = getPrisma();
  if (limit >= 20) {
    await db.emailLimit.deleteMany({ limit: 1000, where: { startsAt: { lt: new Date(Date.now() - 86400000) } } });
    const cutoff = new Date(Date.now() - 90 * 86400000);
    await db.emailJob.deleteMany({ limit: 1000, where: { createdAt: { lt: cutoff } } });
    await db.emailEvent.deleteMany({ limit: 1000, where: { receivedAt: { lt: cutoff } } });
  }
  return processed;
}
