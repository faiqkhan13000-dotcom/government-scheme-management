import { appOrigin, sendingConfig } from "../src/lib/email/config";
import { emailTokenSecret } from "../src/lib/email/tokens";

// No provider calls, database connections or raw validation messages in this preflight.
Object.assign(process.env, { NODE_ENV: "production" });
function check(name: string, validate: () => boolean) {
  let ok = false;
  try {
    ok = validate();
  } catch {
    // Configuration errors can contain input. Only report setting names.
  }
  console.log(ok ? "PASS" : "FAIL", name);
  if (!ok) process.exitCode = 1;
}

check("APP_URL", () => Boolean(appOrigin()));
check("RESEND_API_KEY", () => /^re_[a-zA-Z0-9_-]{16,}$/.test(process.env.RESEND_API_KEY ?? ""));
check("EMAIL_FROM and Resend sending configuration", () => Boolean(sendingConfig()));
check("EMAIL_TOKEN_SECRET", () => Boolean(emailTokenSecret()));
check("CRON_SECRET", () => /^\S{32,}$/.test(process.env.CRON_SECRET ?? ""));
check("RESEND_WEBHOOK_SECRET", () => /^whsec_[A-Za-z0-9+/=_-]{26,}$/.test(process.env.RESEND_WEBHOOK_SECRET ?? ""));
check("EMAIL_CRON_ONLY", () => ["", "0", "1"].includes(process.env.EMAIL_CRON_ONLY ?? ""));
check("independent secrets", () => {
  const secrets = ["RESEND_API_KEY", "EMAIL_TOKEN_SECRET", "CRON_SECRET", "RESEND_WEBHOOK_SECRET"]
    .map(key => process.env[key]).filter(Boolean);
  return new Set(secrets).size === secrets.length;
});
