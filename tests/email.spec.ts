import bcrypt from "bcryptjs";
import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { invite } from "../src/lib/email/accounts";
import { capture, emailLink, testDatabase } from "./email-fixture";

const db = testDatabase();
const email = randomUUID() + "@example.invalid";
const original = "A strong original password.";
const changed = "A different long password.";

test.afterAll(async () => {
  await db.user.deleteMany({ where: { email } });
  await db.$disconnect();
});

test("department registration, verification, sign-in and password recovery", async ({ page, context, browser }) => {
  const submit = () => page.locator('button[type="submit"]').click();
  async function complete(password?: string) {
    if (password) {
      await page.locator('[name="password"]').fill(password);
      await page.locator('[name="confirm"]').fill(password);
    }
    const result = page.waitForResponse(r => r.url().endsWith("/api/account") && r.request().method() === "POST");
    await submit();
    expect((await result).status()).toBe(200);
    if (password === changed) await expect(page).toHaveURL(/sign-in/);
    else await expect(page.locator("form")).toHaveCount(0);
  }
  async function signIn(password: string, success: boolean) {
    await page.goto("/sign-in");
    await page.locator('[name="email"]').fill(email);
    await page.locator('[name="password"]').fill(password);
    await submit();
    if (success) await expect(page).toHaveURL("http://127.0.0.1:3179/dashboard", { timeout: 25000 });
    else await expect(page.getByRole("alert")).toBeVisible({ timeout: 15000 });
  }

  await invite(email, "Browser Test");
  const link = emailLink((await capture()).inbox, "/register");
  await page.goto(link.href);
  await complete(original);
  const inbox = (await capture()).inbox;
  expect(inbox.some(m => m.subject.includes("Welcome"))).toBeTruthy();
  const verify = emailLink(inbox, "/verify");
  await signIn(original, false);
  await page.goto(verify.href);
  await complete();
  expect((await db.user.findUniqueOrThrow({ where: { email } })).emailVerifiedAt).toBeTruthy();
  await signIn(original, true);
  const prior = await browser.newContext({ storageState: await context.storageState() });
  const priorTab = await prior.newPage();
  await priorTab.goto("http://127.0.0.1:3179/dashboard");
  await expect(priorTab).toHaveURL("http://127.0.0.1:3179/dashboard");
  await page.goto("/account/forgot-password");
  await page.locator('[name="email"]').fill(email);
  await complete();
  const reset = emailLink((await capture()).inbox, "/reset-password");
  await page.goto(reset.href);
  await complete(changed);
  await priorTab.reload();
  await expect(priorTab).toHaveURL(/sign-in/);
  await prior.close();
  expect((await capture()).inbox.some(m => m.subject.includes("password"))).toBeTruthy();
  await signIn(original, false);
  await signIn(changed, true);
});

test("mobile email fits the viewport and renders an actionable link", async ({ page }) => {
  const { renderEmail } = await import("../src/lib/email/templates");
  await page.setViewportSize({ width: 320, height: 640 });
  for (const kind of ["INVITE", "VERIFY", "WELCOME", "RESEND", "RESET", "CHANGED"] as const) {
    const url = "https://example.invalid/account/verify#" + "x".repeat(43);
    await page.setContent(renderEmail(kind, "Mobile Test", url).html);
    await expect(page.locator("a").first()).toHaveAttribute("href", url);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
});

test("existing operator-enabled account can sign in without re-registering", async ({ page }) => {
  const legacy = randomUUID() + "@example.invalid";
  const passwordHash = await bcrypt.hash(original, 12);
  const account = await db.user.create({
    data: { name: "Existing account", email: legacy, passwordHash, localLoginEnabled: true, emailVerifiedAt: new Date() },
  });
  try {
    await page.goto("/sign-in");
    await page.locator('[name="email"]').fill(legacy);
    await page.locator('[name="password"]').fill(original);
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL("http://127.0.0.1:3179/dashboard", { timeout: 25000 });
    await expect(page.getByRole("main")).toBeVisible();
    await page.goto("/account/unknown");
    await expect(page.locator("form")).toHaveCount(0);
    await page.goto("/account/resend-verification");
    await expect(page.locator('[name="email"]')).toBeVisible();
  } finally {
    await db.user.delete({ where: { id: account.id } });
  }
});

test("public signup gives a verified user a private dashboard with assigned schemes only", async ({ page }) => {
  const address = randomUUID() + "@example.invalid";
  const code = randomUUID();
  const other = await db.scheme.create({ data: { code, title: "Another department", category: "Test", approvedCost: 1 } });
  try {
    await page.goto("/sign-in");
    await page.getByRole("link", { name: "Sign up" }).click();
    await page.locator('[name="name"]').fill("New Member");
    await page.locator('[name="email"]').fill(address);
    await page.locator('[name="password"]').fill(original);
    await page.locator('[name="confirm"]').fill(original);
    await page.locator('button[type="submit"]').click();
    await expect(page.locator('[name="code"]')).toBeVisible({ timeout: 15000 });
    const pending = await db.user.findUniqueOrThrow({ where: { email: address } });
    expect(pending.role).toBe("USER");
    expect(pending.localLoginEnabled).toBe(false);
    const code = (await capture()).inbox.find(m => m.to.includes(address))?.text.match(/\b\d{6}\b/)?.[0];
    expect(code).toBeTruthy();
    await page.locator('[name="code"]').fill(code!);
    await page.getByRole("button", { name: "Verify and continue" }).click();
    await expect(page).toHaveURL(/dashboard/, { timeout: 25000 });
    await capture();
    await expect(page.getByText("Another department")).toHaveCount(0);
    await page.goto("/schemes/" + other.id);
    await expect(page.getByText("Another department")).toHaveCount(0);
    await db.schemeMembership.create({ data: { schemeId: other.id, userId: pending.id } });
    await page.goto("/dashboard");
    await expect(page.getByText("Another department").first()).toBeVisible();
  } finally {
    await db.scheme.delete({ where: { id: other.id } });
    await db.user.deleteMany({ where: { email: address } });
  }
});
