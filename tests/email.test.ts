import assert from "node:assert/strict";
import test from "node:test";
import { hashPassword, verifyPassword } from "../src/lib/password";
import { address, sendingConfig } from "../src/lib/email/config";
import { digest, newJob, otpFor, codeHash, tokenFor } from "../src/lib/email/tokens";
import { renderEmail } from "../src/lib/email/templates";
import { requestInput } from "../src/lib/email/accounts";

process.env.EMAIL_TOKEN_SECRET = "test-only-random-secret-for-unit-tests";
const user = { id: "unit", email: "test@example.invalid" };

test("tokens are independent, purpose-bound and stored as hashes", () => {
  const job = newJob(user, "VERIFY");
  const token = tokenFor(job.id, job.kind);
  assert.match(token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(job.tokenHash, digest(token));
  assert.ok(!JSON.stringify(job).includes(token));
  assert.notEqual(tokenFor(job.id, "RESET"), token);
  assert.notEqual(newJob(user, "VERIFY").tokenHash, job.tokenHash);
  assert.equal(digest("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});

test("reset expires in 30 minutes and verification in 24 hours", () => {
  assert.equal(newJob(user, "RESET", new Date(0)).expiresAt?.getTime(), 1800000);
  assert.equal(newJob(user, "VERIFY", new Date(0)).expiresAt?.getTime(), 86400000);
});

test("all messages render responsive escaped HTML and a text fallback", () => {
  const url = "https://example.invalid/account/verify#abc";
  for (const kind of ["WELCOME", "VERIFY", "RESET", "RESEND", "CHANGED", "INVITE"] as const) {
    const message = renderEmail(kind, "<b>Jane</b>", url);
    assert.ok(message.text.includes(url) && message.html.includes('href="' + url + '"'));
    assert.ok(message.html.includes("&lt;b&gt;Jane") && message.html.includes("viewport"));
    assert.doesNotMatch(message.html, /<img|<script|<b>Jane/i);
    assert.doesNotMatch(message.subject, /[\r\n]/);
  }
});

test("input rules reject injected headers, insecure origins and invalid tokens", () => {
  assert.equal(address.safeParse("x@y.com\r\nBcc: x@y.com").success, false);
  assert.equal(requestInput.safeParse({ flow: "verify", token: "bad" }).success, false);
  process.env.RESEND_API_KEY = "re_test";
  process.env.APP_URL = "https://example.invalid";
  process.env.EMAIL_FROM = "Department <sender@example.invalid>";
  assert.equal(sendingConfig().origin, process.env.APP_URL);
  process.env.APP_URL = "http://example.invalid";
  assert.throws(sendingConfig);
  process.env.EMAIL_FROM = "a@b.com\nCc: test@example.org";
  assert.throws(sendingConfig);
});

test("registration and reset enforce password strength and check the full value", async () => {
  for (const password of ["A longer passphrase for testing", "😀office".repeat(12)]) {
    for (const flow of ["register", "reset-password"]) {
      const input = { flow, token: "a".repeat(43), password };
      assert.equal(requestInput.safeParse(input).success, true);
      assert.equal(requestInput.safeParse({ ...input, password: "short" }).success, false);
    }
    const hash = await hashPassword(password);
    assert.equal(await verifyPassword(password, hash), true);
    assert.equal(await verifyPassword(password + "x", hash), false);
  }
});

test("OTP verification stores a keyed digest, not the email code", () => {
  const job = newJob(user, "OTP", new Date(0));
  const code = otpFor(job.id);
  assert.match(code, /^\d{6}$/);
  assert.equal(job.expiresAt?.getTime(), 300000);
  assert.equal(job.tokenHash, codeHash(job.id, code));
  assert.notEqual(job.tokenHash, digest(code));
  const rendered = renderEmail("OTP", "Test Person", "https://example.invalid", code);
  assert.ok(rendered.text.includes(code) && rendered.html.includes(code));
});

test("notification templates keep user text escaped", () => {
  for (const kind of ["TASK", "SCHEME", "REVIEW"] as const) {
    const rendered = renderEmail(kind, "Portal member", "https://example.invalid", "<tag> & detail");
    assert.ok(rendered.html.includes("&lt;tag&gt;") && !rendered.html.includes("<tag>"));
    assert.ok(rendered.text.includes("<tag> & detail"));
  }
});

test("production configuration rejects sandbox senders, development overrides and shared secrets", async () => {
  const { emailTokenSecret } = await import("../src/lib/email/tokens");
  const previous = process.env;
  try {
    process.env = { ...previous, NODE_ENV: "production", APP_URL: "https://portal.example.org",
      RESEND_API_KEY: "re_synthetic_secret", EMAIL_FROM: "sender@resend.dev", RESEND_DEBUG: "", RESEND_BASE_URL: "" };
    assert.throws(sendingConfig);
    process.env.EMAIL_FROM = "sender@portal.example.org";
    assert.equal(sendingConfig().origin, "https://portal.example.org");
    process.env.RESEND_DEBUG = "true";
    assert.throws(sendingConfig);
    process.env.RESEND_DEBUG = "";
    process.env.RESEND_BASE_URL = "https://example.invalid";
    assert.throws(sendingConfig);
    process.env.RESEND_BASE_URL = "";
    process.env.APP_URL = "https://localhost";
    assert.throws(sendingConfig);
    process.env.EMAIL_TOKEN_SECRET = process.env.CRON_SECRET = crypto.randomUUID();
    assert.throws(emailTokenSecret);
  } finally {
    process.env = previous;
  }
});
