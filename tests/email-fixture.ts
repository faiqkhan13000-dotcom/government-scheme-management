import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { getPrisma } from "../src/lib/prisma";
import { drain } from "../src/lib/email/delivery";

export function testDatabase() {
  const url = new URL(process.env.DATABASE_URL ?? "");
  assert.ok(["localhost", "127.0.0.1"].includes(url.hostname) && url.pathname === "/sms_email_test" && !url.search,
    "Use a dedicated local sms_email_test database without query parameters.");
  Object.assign(process.env, {
    APP_URL: "http://127.0.0.1:3179", EMAIL_TOKEN_SECRET: "local-test-only-not-real-01234567891234567",
    EMAIL_FROM: "sender@example.invalid", RESEND_API_KEY: "re_local_test",
  });
  return getPrisma();
}

export type Message = { to: string[]; from: string; html: string; text: string; subject: string };

export async function capture(status = 200) {
  const inbox: Message[] = [];
  const keys: string[] = [];
  const original = global.fetch;
  global.fetch = async (input, init) => {
    assert.equal(String(input), "https://api.resend.com/emails");
    const message: Message = JSON.parse(String(init?.body));
    assert.ok(message.to.every(to => to.endsWith("@example.invalid")));
    keys.push(new Headers(init?.headers).get("idempotency-key") ?? "");
    inbox.push(message);
    return Response.json(status === 200 ? { id: randomUUID() } :
      { statusCode: status, name: status === 429 ? "rate_limit_exceeded" : "application_error", message: "test failure" }, { status });
  };
  try {
    // The mock has no provider quota. Reset the shared send window between batches.
    const db = getPrisma();
    await db.emailLimit.deleteMany({ where: { key: "resend:next-send" } });
    await drain(19);
    assert.ok(inbox.length < 19);
  } finally {
    global.fetch = original;
  }
  return { inbox, keys };
}

export function emailLink(messages: Message[], path: string) {
  const link = messages.map(m => m.text.match(/http[^\s]+/)?.[0]).find(link => link?.includes(path));
  assert.ok(link, "Missing email link for " + path);
  assert.ok(messages.some(m => m.html.includes('href="' + link + '"')));
  return new URL(link);
}
