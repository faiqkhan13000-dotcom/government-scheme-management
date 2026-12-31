import { defineConfig } from "@playwright/test";

const database = new URL(process.env.DATABASE_URL ?? "");
if (!["localhost", "127.0.0.1"].includes(database.hostname) || database.pathname !== "/sms_email_test" || database.search) {
  throw new Error("Use the isolated local sms_email_test database.");
}

const origin = "http://127.0.0.1:3179";
export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  workers: 1,
  timeout: 90000,
  use: {
    baseURL: origin,
    launchOptions: { executablePath: process.env.TEST_CHROMIUM },
  },
  webServer: {
    command: "npx next dev --hostname 127.0.0.1 --port 3179",
    url: origin + "/sign-in",
    timeout: 120000,
    env: {
      PORTAL_E2E: "1",
      DATABASE_URL: process.env.DATABASE_URL ?? "",
      EMAIL_TOKEN_SECRET: "local-test-only-not-real-01234567891234567",
      DOCUMENT_STORAGE_DIR: "test-results/private-uploads", DOCUMENT_APP_ORIGIN: origin,
      SUPABASE_URL: "", SUPABASE_SECRET_KEY: "", SUPABASE_STORAGE_BUCKET: "", VERCEL: "",
      EMAIL_CRON_ONLY: "1", APP_URL: origin, RESEND_API_KEY: "re_local_test", EMAIL_FROM: "sender@example.invalid",
      CRON_SECRET: "disabled", RESEND_WEBHOOK_SECRET: "disabled",
    },
  },
});
