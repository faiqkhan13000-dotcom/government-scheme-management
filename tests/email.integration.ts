import { test, after } from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { accountRequest, invite } from "../src/lib/email/accounts";
import { newJob, tokenFor } from "../src/lib/email/tokens";
import { POST as webhook } from "../src/app/api/webhooks/resend/route";
import { POST as post } from "../src/app/api/account/route";
import { capture, emailLink, testDatabase } from "./email-fixture";

const db = testDatabase();
const email = randomUUID() + "@example.invalid";
const password = "A long password for testing.";
const request = (flow: string, token?: string) => accountRequest({ flow, token, email, password }, email);
after(async () => {
  await db.user.deleteMany({ where: { email } });
  await db.$disconnect();
});

test("invalid input, same-origin checks and generic unknown account response", async () => {
  assert.equal((await accountRequest({ flow: "forgot-password", email: "invalid" }, email)).status, 400);
  assert.equal((await post(new Request("http://localhost", { method: "POST" }))).status, 403);
  const response = await accountRequest({ flow: "forgot-password", email: randomUUID() + "@example.invalid" }, email);
  assert.equal(response.status, 200);
  assert.equal(await db.emailJob.count({ where: { user: { email } } }), 0);
});

test("OTP signup, cooldown, expiry, attempt cap, duplicate signup and atomic verification", async () => {
  const target = randomUUID() + "@example.invalid";
  const signup = { flow: "signup", name: "Portal Member", email: target, password, role: "ADMIN" };
  const send = (input: unknown) => accountRequest(input, target);
  try {
    assert.equal((await send({ ...signup, password: "weak" })).status, 400);
    const result = await send(signup);
    assert.ok("challenge" in result);
    const user = await db.user.findUniqueOrThrow({ where: { email: target } });
    assert.equal(user.role, "USER");
    assert.equal(user.emailVerifiedAt, null);
    const resend = { email: target, challenge: result.challenge, flow: "resend-otp" };
    await send(resend);
    await send(signup);
    assert.equal(await db.emailJob.count({ where: { userId: user.id } }), 1);
    const nextCode = async () => {
      const message = (await capture()).inbox.find(m => m.to.includes(target));
      const code = message?.text.match(/\b[0-9]{6}\b/)?.[0];
      assert.ok(code);
      return { ...resend, flow: "otp", code };
    };
    const refresh = async () => {
      const { digest } = await import("../src/lib/email/tokens");
      await db.emailLimit.update({ where: { key: digest("otp:" + target + ":minute") }, data: { startsAt: new Date(0) } });
      await send(resend);
      return nextCode();
    };
    const first = await nextCode();
    assert.equal((await send({ ...first, challenge: "q".repeat(43) })).status, 400);
    assert.equal((await send({ ...first, role: "ADMIN", code: "01234" })).status, 400);
    assert.equal(await db.authSession.count({ where: { userId: user.id } }), 0);
    await db.emailJob.updateMany({ where: { userId: user.id }, data: { expiresAt: new Date(0) } });
    assert.equal((await send(first)).status, 400);
    const second = await refresh();
    for (let n = 0; n < 5; n++) {
      assert.equal((await send({ ...second, code: second.code === "000000" ? "111111" : "000000" })).status, 400);
    }
    assert.equal((await send(second)).status, 400);
    const third = await refresh();
    const results = await Promise.all([send(third), send(third)]);
    assert.deepEqual(results.map(r => r.status).sort(), [200, 400]);
    assert.equal((await send(third)).status, 400);
    assert.ok((await db.user.findUniqueOrThrow({ where: { email: target } })).emailVerifiedAt);
    await capture();
  } finally {
    await db.user.deleteMany({ where: { email: target } });
  }
});

test("invitation, registration, verification, reset, concurrency, expiry, delivery and recovery", async t => {
  await invite(email, "Test person");
  const invitation = emailLink((await capture()).inbox, "/register").hash.slice(1);
  assert.equal((await request("register", invitation)).status, 200);
  assert.equal((await request("register", invitation)).status, 400);
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  assert.equal(user.emailVerifiedAt, null);
  const mail = (await capture()).inbox;
  assert.equal(mail.length, 2);
  assert.ok(mail.some(m => m.subject.includes("Welcome") && m.text.includes("Test person")));
  let verification = emailLink(mail, "/verify").hash.slice(1);
  assert.equal((await request("verify", "a".repeat(43))).status, 400);
  assert.equal((await request("reset-password", verification)).status, 400);
  async function expired(kind: "VERIFY" | "RESET", flow: string) {
    const job = newJob(user, kind, new Date(0));
    await db.emailJob.create({ data: job });
    assert.equal((await request(flow, tokenFor(job.id, kind))).status, 400);
  }
  await t.test("expired verification and throttled resend", async () => {
    await expired("VERIFY", "verify");
    const results = await Promise.all([request("resend-verification"), request("resend-verification")]);
    assert.equal(results[0].message, results[1].message);
    assert.equal(results[0].status, results[1].status);
    assert.equal(results.filter(result => "queued" in result && result.queued).length, 1);
    assert.equal(await db.emailJob.count({ where: { userId: user.id, kind: "RESEND" } }), 1);
    verification = emailLink((await capture()).inbox, "/verify").hash.slice(1);
  });
  await t.test("atomic single-use verification", async () => {
    const results = await Promise.all([request("verify", verification), request("verify", verification)]);
    assert.deepEqual(results.map(r => r.status).sort(), [200, 400]);
    assert.ok((await db.user.findUniqueOrThrow({ where: { email } })).emailVerifiedAt);
  });
  await t.test("forgot password, expired, invalid, single-use reset and revocation", async () => {
    await expired("RESET", "reset-password");
    assert.equal((await request("reset-password", "z".repeat(43))).status, 400);
    await db.authSession.create({ data: { userId: user.id, tokenHash: randomUUID(), expiresAt: new Date(Date.now() + 500000) } });
    await request("forgot-password");
    const token = emailLink((await capture()).inbox, "/reset-password").hash.slice(1);
    assert.equal((await request("reset-password", token)).status, 200);
    assert.equal((await request("reset-password", token)).status, 400);
    assert.equal(await db.authSession.count({ where: { userId: user.id } }), 0);
  });
  await t.test("Resend throttling and retry reuse the same idempotency key", async () => {
    const failed = await capture(429);
    const job = await db.emailJob.findFirstOrThrow({ where: { userId: user.id, kind: "CHANGED" } });
    assert.ok(job.nextAttempt && job.nextAttempt > new Date() && !job.acceptedAt);
    assert.ok(failed.keys[0]);
    await db.emailJob.update({ where: { id: job.id }, data: { nextAttempt: new Date(0) } });
    assert.deepEqual((await capture()).keys, failed.keys);
    assert.ok((await db.emailJob.findUniqueOrThrow({ where: { id: job.id } })).acceptedAt);
  });
  await t.test("temporary server errors retry and invalid API credentials stop", async () => {
    const job = newJob(user, "WELCOME");
    await db.emailJob.create({ data: job });
    const first = await capture(503);
    const pending = await db.emailJob.findUniqueOrThrow({ where: { id: job.id } });
    assert.ok(pending.nextAttempt && pending.nextAttempt > new Date());
    await db.emailJob.update({ where: { id: job.id }, data: { nextAttempt: new Date(0) } });
    const last = await capture(401);
    assert.deepEqual(first.keys, last.keys);
    const stopped = await db.emailJob.findUniqueOrThrow({ where: { id: job.id } });
    assert.equal(stopped.nextAttempt, null);
    assert.equal(stopped.failure, "http_401");
  });
  await t.test("database error rolls back account and mail together", async () => {
    const count = await db.emailJob.count();
    const job = newJob(user, "WELCOME");
    await assert.rejects(db.$transaction(async tx => {
      await tx.user.update({ where: { id: user.id }, data: { name: "Changed" } });
      await tx.emailJob.create({ data: job });
      await tx.emailJob.create({ data: job });
    }));
    assert.equal(await db.emailJob.count(), count);
    assert.equal((await db.user.findUniqueOrThrow({ where: { email } })).name, user.name);
  });
});

test("signed delivery and bounce events, replay deduplication and tampering", async () => {
  const key = Buffer.from(randomUUID());
  process.env.RESEND_WEBHOOK_SECRET = "whsec_" + key.toString("base64");
  const providerId = randomUUID();
  for (const type of ["email.sent", "email.delivered", "email.bounced", "email.complained", "email.delivery_delayed", "email.failed", "email.suppressed"]) {
    const id = randomUUID();
    const body = JSON.stringify({ type, created_at: new Date().toISOString(), data: { email_id: providerId } });
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = createHmac("sha256", key).update([id, timestamp, body].join(".")).digest("base64");
    const call = (payload: string) => webhook(new Request("http://localhost", {
      method: "POST", body: payload, headers: { "svix-id": id, "svix-timestamp": timestamp, "svix-signature": "v1," + signature },
    }));
    assert.equal((await call(body + " ")).status, 400);
    assert.equal((await call(body)).status, 204);
    assert.equal((await call(body)).status, 204);
  }
  assert.equal((await db.emailEvent.deleteMany({ where: { providerId } })).count, 7);
});

test("source limits, oversized requests, cron authentication and generic service errors", async () => {
  const { GET } = await import("../src/app/api/cron/email/route");
  process.env.CRON_SECRET = randomUUID();
  assert.equal((await GET(new Request("http://localhost"))).status, 401);
  const source = randomUUID();
  const input = { flow: "verify", token: "z".repeat(43) };
  for (let index = 0; index < 30; index++) assert.equal((await accountRequest(input, source)).status, 400);
  assert.equal((await accountRequest(input, source)).status, 429);
  const make = (body: string) => new Request("http://localhost", {
    method: "POST", headers: { origin: process.env.APP_URL!, "Content-Type": "application/json" }, body,
  });
  assert.equal((await post(make("a".repeat(4097)))).status, 413);
  for (const malformed of ["{", "null", "true", "[]", '{"flow":"unknown"}']) {
    assert.equal((await post(make(malformed))).status, 400);
  }
  const authorized = new Request("http://localhost/api/cron/email", {
    headers: { authorization: "Bearer " + process.env.CRON_SECRET },
  });
  const empty = await GET(authorized);
  assert.equal(empty.status, 200);
  assert.deepEqual(await empty.json(), { processed: 0 });
  const { spawnSync } = await import("node:child_process");
  const offline = spawnSync(process.execPath, ["--import", "tsx", "-e", `
    const { POST } = require("./src/app/api/account/route.ts");
    POST(new Request("http://localhost", {
      method: "POST", headers: { origin: process.env.APP_URL, "Content-Type": "application/json" },
      body: JSON.stringify({ flow: "verify", token: "z".repeat(43) })
    })).then(async result => console.log(result.status, await result.text()));
  `], {
    env: { ...process.env, DATABASE_URL: "postgresql://test@127.0.0.1:1/sms_email_test?connect_timeout=1" },
    encoding: "utf8", timeout: 15000,
  });
  assert.equal(offline.status, 0);
  assert.match(offline.stdout, /^503 /);
  assert.doesNotMatch(offline.stdout + offline.stderr, /127\.0\.0\.1:1|PrismaClient|zzz{20}/);
});

test("parallel senders share a slot, prioritize OTP and respect provider backoff", async () => {
  const { deliverOne } = await import("../src/lib/email/delivery");
  const user = await db.user.create({ data: {
    email: randomUUID() + "@example.invalid", name: "Worker checks", passwordHash: "!test",
  } });
  const original = global.fetch;
  const gate = { key: "resend:next-send" };
  const unlock = () => db.emailLimit.deleteMany({ where: gate });
  const first = newJob(user, "OTP");
  const second = newJob(user, "RESET");
  const third = newJob(user, "WELCOME");
  const calls: string[] = [];
  try {
    await unlock();
    await db.emailJob.createMany({ data: [third, second, first] });
    global.fetch = async (_, init) => {
      calls.push(new Headers(init?.headers).get("idempotency-key") ?? "");
      assert.ok(init?.signal);
      return Response.json({ statusCode: 429, name: "rate_limit_exceeded", message: "throttled" },
        { status: 429, headers: { "retry-after": "120" } });
    };
    await Promise.all(Array.from({ length: 12 }, () => deliverOne()));
    assert.deepEqual(calls, ["scheme/" + first.id]);
    const job = await db.emailJob.findUniqueOrThrow({ where: { id: first.id } });
    assert.ok(job.nextAttempt && job.nextAttempt.getTime() > Date.now() + 110000);
    assert.ok((await db.emailLimit.findUniqueOrThrow({ where: gate })).startsAt.getTime() > Date.now() + 110000);
    await unlock();
    global.fetch = async () => { throw new Error("simulated disconnect"); };
    await deliverOne();
    const lost = await db.emailJob.findUniqueOrThrow({ where: { id: second.id } });
    assert.ok(lost.nextAttempt && !lost.acceptedAt && lost.attempts === 1);
    await unlock();
    await db.emailJob.update({ where: { id: third.id }, data: { attempts: 7 } });
    await deliverOne();
    const exhausted = await db.emailJob.findUniqueOrThrow({ where: { id: third.id } });
    assert.equal(exhausted.attempts, 8);
    assert.equal(exhausted.nextAttempt, null);
    await unlock();
    await db.emailJob.update({ where: { id: first.id }, data: { expiresAt: new Date(0), nextAttempt: new Date(0) } });
    assert.equal((await capture()).inbox.length, 0);
  } finally {
    global.fetch = original;
    await unlock();
    await db.user.delete({ where: { id: user.id } });
  }
});

test("worker restart reclaims only expired leases and skips changed or disabled recipients", async () => {
  const user = await db.user.create({ data: {
    email: randomUUID() + "@example.invalid", name: "Recovery", passwordHash: "!fixture",
  } });
  try {
    const link = newJob(user, "RESET");
    await db.emailJob.create({ data: { ...link, attempts: 1, nextAttempt: new Date(Date.now() + 60000) } });
    assert.equal((await capture()).inbox.length, 0);
    await db.emailJob.update({ where: { id: link.id }, data: { nextAttempt: new Date(0) } });
    const recovered = await capture();
    assert.deepEqual(recovered.keys, ["scheme/" + link.id]);
    assert.equal(emailLink(recovered.inbox, "/reset-password").hash.slice(1), tokenFor(link.id, "RESET"));
    assert.equal((await capture()).inbox.length, 0);
    const replacement = randomUUID() + "@example.invalid";
    await db.emailJob.create({ data: newJob(user, "WELCOME") });
    await db.user.update({ where: { id: user.id }, data: { email: replacement } });
    assert.equal((await capture()).inbox.length, 0);
    await db.emailJob.create({ data: newJob({ ...user, email: replacement }, "WELCOME") });
    await db.user.update({ where: { id: user.id }, data: { isActive: false } });
    assert.equal((await capture()).inbox.length, 0);
    assert.equal(await db.emailJob.count({ where: { userId: user.id, nextAttempt: null, acceptedAt: null } }), 2);
  } finally {
    await db.user.delete({ where: { id: user.id } });
  }
});
