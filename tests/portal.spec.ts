import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { hashPassword } from "../src/lib/password";
import { capture, testDatabase } from "./email-fixture";
import { formats } from "../src/lib/document-categories";

const db = testDatabase();
const password = "A test-only registration phrase.";
const sample = Buffer.from("%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n");
const id = randomUUID();

async function login(page: Page, email: string, route: string) {
  await page.goto("/sign-in");
  await page.locator('[name="email"]').fill(email);
  await page.locator('[name="password"]').fill(password);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(new RegExp(route + "$"), { timeout: 30000 });
}

test("private workspaces, server authorization, submission, assignment, document review and access revocation", async ({ page, browser, baseURL }) => {
  test.setTimeout(185000);
  const passwordHash = await hashPassword(password);
  const accounts = ["owner", "member", "operator"].map(name => ({
    name, email: id + name + "@example.invalid", passwordHash, emailVerifiedAt: new Date(), localLoginEnabled: true,
    role: name === "operator" ? "ADMIN" as const : "USER" as const,
  }));
  const [owner, member, admin] = await Promise.all(accounts.map(data => db.user.create({ data, select: { id: true, email: true } })));
  const state = { schemeId: "" };
  const prefix = randomUUID().slice(0, 12);
  const directory = Array.from({ length: 1000 }, (_, i) => ({
    name: prefix + "-" + i.toString().padStart(4, "0"), email: prefix + i + "@example.invalid",
    passwordHash, isActive: false,
  }));
  const adminPage = await browser.newPage({ baseURL });
  const otherPage = await browser.newPage({ baseURL });
  try {
    expect((await page.request.get("/api/admin/activity")).status()).toBe(401);
    await page.setViewportSize({ width: 390, height: 844 });
    await login(page, owner.email, "/dashboard");
    const revoked = await page.context().cookies();
    expect(revoked.some(cookie => cookie.httpOnly && cookie.sameSite === "Lax")).toBeTruthy();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    const denied = await page.request.get("/api/admin/activity");
    if (denied.status() !== 403) console.log("Denied response", denied.status(), new URL(denied.url()).pathname, denied.headers()["content-type"]);
    expect(denied.status()).toBe(403);
    await page.setViewportSize({ width: 1200, height: 900 });
    await expect(page.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();
    await expect(page.locator("aside nav a")).toHaveText(["Dashboard", "Schemes", "Notifications", "Profile settings", "My documents", "Letter", "RFB", "Agreement", "PCI"]);
    await expect(page.getByRole("heading", { name: "Development schemes" })).toBeVisible();
    await page.goto("/notifications");
    await expect(page.getByRole("main")).toBeVisible();
    await page.goto("/profile");
    await expect(page.getByText(owner.email, { exact: false }).first()).toBeVisible();
    await page.goto("/admin");
    await expect(page.getByText("Admin Dashboard")).toHaveCount(0);
    await page.goto("/?view=schemes");
    await expect(page.getByRole("button", { name: "Search" })).toBeVisible();
    await expect(page.getByRole("link", { name: "User management" })).toHaveCount(0);
    await page.goto("/admin/users");
    await expect(page.getByText(admin.email)).toHaveCount(0);
    await expect(page.getByText("User management", { exact: true })).toHaveCount(0);
    await page.goto("/schemes/new");
    await expect(page.locator('[name="wing"], [name="focalContact"]')).toHaveCount(0);
    await page.locator("fieldset").filter({ hasText: "Scheme information" }).locator('[name="district"]').fill("Lahore");
    const code = "QA-" + id;
    await page.locator('[name="code"]').fill(code);
    await page.locator('[name="category"]').fill("Monitoring");
    await page.locator('[name="title"]').fill("River monitoring stations");
    await page.locator('[name="approvedCost"]').fill("12.5");
    await expect(page.locator('[name="status"] option[value="APPROVED"]')).toHaveCount(0);
    await page.getByRole("button", { name: "Create scheme", exact: true }).click();
    await expect(page).toHaveURL(/schemes\/(?!new)/, { timeout: 25000 });
    const scheme = await db.scheme.findUniqueOrThrow({ where: { code } });
    state.schemeId = scheme.id;
    expect(scheme.ownerId).toBe(owner.id);
    expect(scheme.status).toBe("ONGOING");
    await page.goto("/dashboard");
    await page.getByRole("searchbox", { name: "Search schemes" }).fill(code);
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect(page).toHaveURL(/dashboard\?q=QA-/);
    await expect(page.getByRole("link", { name: scheme.title })).toBeVisible();
    const categoryCell = page.getByRole("row").filter({ hasText: scheme.title }).getByRole("cell").nth(1);
    await categoryCell.scrollIntoViewIfNeeded();
    const bounds = await categoryCell.boundingBox();
    if (!bounds) throw new Error("Dashboard scheme category is hidden.");
    await page.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    await expect(page).toHaveURL(new RegExp("/schemes/" + scheme.id + "$"));
    await expect(page.getByText("In Progress", { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Add task", exact: true })).toBeVisible();
    await page.goBack();
    await page.getByText("Filters", { exact: true }).click();
    await page.getByLabel("Category", { exact: true }).fill("Missing category");
    await page.getByRole("button", { name: "Apply filters" }).click();
    await expect(page.getByText("No matching schemes on this page.")).toBeVisible();
    await login(otherPage, member.email, "/dashboard");
    await otherPage.goto("/schemes/" + scheme.id);
    await expect(otherPage.getByText(scheme.title)).toHaveCount(0);
    await expect(otherPage.getByText("Administration", { exact: true })).toHaveCount(0);
    await expect(otherPage.getByRole("button", { name: "Edit scheme" })).toHaveCount(0);
    await login(adminPage, admin.email, "/admin");
    await expect(adminPage.getByRole("heading", { name: "Admin Dashboard" })).toBeVisible();
    expect((await adminPage.request.get("/api/admin/activity")).status()).toBe(200);
    await adminPage.setViewportSize({ width: 768, height: 1024 });
    await db.user.createMany({ data: directory });
    await adminPage.goto("/admin/users?q=" + prefix);
    await expect(adminPage.locator("tbody tr")).toHaveCount(25);
    expect(await adminPage.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(768);
    await adminPage.goto("/admin/users?q=" + prefix + "&page=40");
    await expect(adminPage.locator("tbody tr")).toHaveCount(25);
    await adminPage.goto("/admin/users?q=" + prefix + "&page=41");
    await expect(adminPage.locator("tbody tr")).toHaveCount(0);
    const started = performance.now();
    const results = await Promise.all(Array.from({ length: 10 }, () => adminPage.request.get("/admin")));
    expect(results.every(result => result.status() === 200)).toBeTruthy();
    console.info("Ten parallel local admin renders (ms)", Math.round(performance.now() - started));
    await adminPage.goto("/admin/users/" + owner.id);
    await expect(adminPage.getByText(owner.email, { exact: false }).first()).toBeVisible();
    await expect(adminPage.locator("body")).not.toContainText(passwordHash);
    await adminPage.setViewportSize({ width: 1350, height: 900 });
    await adminPage.goto("/admin/users/" + member.id);
    await adminPage.locator('[name="code"]').fill(scheme.code);
    await adminPage.getByRole("button", { name: "Assign scheme", exact: true }).click();
    await expect.poll(() => db.schemeMembership.count({ where: { schemeId: scheme.id, userId: member.id } }), { timeout: 15000 }).toBe(1);
    await adminPage.goto("/schemes/" + scheme.id);
    await adminPage.getByRole("button", { name: "Edit scheme" }).first().click();
    const dialog = adminPage.getByRole("dialog");
    await dialog.locator('[name="status"]').selectOption("APPROVED");
    await dialog.locator('[name="feedback"]').fill("Approved by panel");
    await dialog.getByRole("button", { name: "Save scheme" }).click();
    await expect(dialog).toHaveCount(0, { timeout: 15000 });
    await expect(adminPage.getByText("Approved by panel", { exact: false }).first()).toBeVisible();
    await adminPage.getByRole("button", { name: "New task" }).first().click();
    await expect(dialog.locator('[name="status"] option')).toHaveText(["Pending", "In progress", "OK"]);
    await dialog.locator('[name="title"]').fill("Check field report");
    await dialog.locator('[name="assigneeId"]').selectOption(owner.id);
    await dialog.locator('[name="priority"]').selectOption("HIGH");
    await dialog.getByRole("button", { name: "Add task" }).click();
    await expect(adminPage.getByText("Check field report").first()).toBeVisible({ timeout: 15000 });
    const task = await db.task.findFirstOrThrow({ where: { schemeId: scheme.id, assigneeId: owner.id } });
    await db.task.create({ data: { schemeId: scheme.id, assigneeId: member.id, title: "Private follow-up" } });
    await page.goto("/tasks");
    await expect(page.locator('[name="assigneeId"]')).toHaveCount(0);
    await expect(page.locator('[name="role"]')).toHaveCount(0);
    await expect(page.getByText("Private follow-up")).toHaveCount(0);
    await page.locator('[name="status"]').selectOption("OK");
    await page.getByRole("button", { name: "Save progress" }).click();
    await expect.poll(async () => (await db.task.findUniqueOrThrow({ where: { id: task.id } })).status).toBe("OK");
    const api = "/api/schemes/" + scheme.id + "/documents";
    const headers = { Origin: baseURL!, "Content-Type": formats.pdf, "X-Document-Filename": "budget.pdf" };
    expect((await page.request.post(api + "?category=PC1", { data: "text", headers })).status()).toBe(415);
    expect((await page.request.post(api + "?category=PC1", { data: sample, headers: { ...headers, Origin: "https://example.invalid" } })).status()).toBe(403);
    const response = await page.request.post(api + "?category=PC1&taskId=" + task.id, { data: sample, headers });
    expect(await response.text()).toContain("version");
    expect(response.status()).toBe(201);
    const url = api + "/" + (await response.json()).id;
    expect(await (await page.request.get(url + "?download=1")).body()).toEqual(sample);
    await otherPage.goto("/schemes/" + scheme.id);
    await expect(otherPage.getByText("Private follow-up").first()).toBeVisible();
    await expect(otherPage.getByText("Check field report")).toHaveCount(0);
    expect((await otherPage.request.get(url)).status()).toBe(404);
    expect((await otherPage.request.put(url, { data: sample, headers })).status()).toBe(404);
    expect((await otherPage.request.post(api + "?category=PC1&taskId=" + task.id, { data: sample, headers })).status()).toBe(404);
    expect((await otherPage.request.delete(url, { headers })).status()).toBe(403);
    expect((await adminPage.request.get(url)).status()).toBe(200);
    await adminPage.goto("/documents");
    await adminPage.getByRole("button", { name: "Review document" }).first().click();
    await dialog.locator('[name="status"]').selectOption("APPROVED");
    await dialog.locator('[name="feedback"]').fill("Budget accepted");
    await dialog.getByRole("button", { name: "Submit decision" }).click();
    await expect(dialog).toHaveCount(0);
    await page.goto("/schemes/" + scheme.id);
    await page.getByRole("button", { name: "Add task", exact: true }).click();
    const personal = page.getByRole("dialog");
    await expect(personal.locator('[name="assigneeId"], [name="feedback"]')).toHaveCount(0);
    await personal.locator('[name="title"]').fill("Prepare report");
    await personal.getByRole("button", { name: "Add task" }).click();
    await expect(page.getByText("Prepare report", { exact: true }).first()).toBeVisible({ timeout: 15000 });
    await expect.poll(() => db.task.count({ where: { schemeId: scheme.id, assigneeId: owner.id, title: "Prepare report" } })).toBe(1);
    await page.goto("/documents");
    await expect(page.getByText(/Budget accepted/)).toBeVisible();
    expect((await page.request.put(url, { data: sample, headers })).status()).toBe(409);
    expect(await db.notification.count({ where: { userId: owner.id } })).toBeGreaterThanOrEqual(3);
    const updates = await db.emailJob.findMany({
      where: { userId: owner.id, kind: { in: ["SCHEME", "TASK", "REVIEW"] } },
      select: { kind: true, id: true },
    });
    expect(new Set(updates.map(row => row.kind))).toEqual(new Set(["SCHEME", "TASK", "REVIEW"]));
    const { inbox } = await capture();
    const mine = inbox.filter(mail => mail.to.includes(owner.email));
    for (const detail of ["Approved by panel", "Check field report", "Budget accepted"]) {
      expect(mine.some(mail => mail.text.includes(detail) && mail.html.includes(detail))).toBeTruthy();
    }
    expect(inbox.some(mail => mail.to.includes(member.email) && mail.text.includes("Check field report"))).toBeFalsy();
    expect(await db.emailJob.count({ where: {
      id: { in: updates.map(row => row.id) }, acceptedAt: { not: null }, nextAttempt: null,
    } })).toBe(updates.length);
    await adminPage.goto("/admin/users/" + owner.id);
    await adminPage.locator('[name="active"]').uncheck();
    await adminPage.locator('[name="confirm"]').first().check();
    await adminPage.getByRole("button", { name: "Update account" }).click();
    await expect.poll(async () => (await db.user.findUniqueOrThrow({ where: { id: owner.id } })).isActive).toBe(false);
    expect((await page.request.get(url)).status()).toBe(401);
    await db.authSession.updateMany({ where: { userId: member.id }, data: { expiresAt: new Date(0) } });
    await otherPage.goto("/dashboard");
    await expect(otherPage).toHaveURL(/sign-in/);
    await adminPage.goto("/admin/users/" + member.id);
    await adminPage.locator('[name="role"]').selectOption("ADMIN");
    await adminPage.locator('[name="confirm"]').first().check();
    await adminPage.getByRole("button", { name: "Update account" }).click();
    await expect.poll(async () => (await db.user.findUniqueOrThrow({ where: { id: member.id } })).role).toBe("ADMIN");
    expect(await db.authSession.count({ where: { userId: member.id } })).toBe(0);
  } finally {
    await adminPage.close();
    await otherPage.close();
    if (state.schemeId) {
      await db.document.deleteMany({ where: { schemeId: state.schemeId } });
      await db.task.deleteMany({ where: { schemeId: state.schemeId } });
    }
    await db.scheme.deleteMany({ where: { code: "QA-" + id } });
    const ids = [admin.id, owner.id, member.id];
    await db.auditLog.deleteMany({ where: { userId: { in: ids } } });
    await db.user.deleteMany({ where: { email: { in: directory.map(row => row.email) } } });
    await db.user.deleteMany({ where: { id: { in: ids } } });
  }
});
