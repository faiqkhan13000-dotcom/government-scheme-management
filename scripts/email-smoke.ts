import { randomUUID } from "node:crypto";
import { Resend } from "resend";
import { address, sendingConfig } from "../src/lib/email/config";
import { renderEmail } from "../src/lib/email/templates";

async function main() {
  const mode = process.argv[2];
  const { key, from, origin } = sendingConfig();
  const client = new Resend(key);
  const recipients = mode === "provider" ? ["delivered@resend.dev", "bounced@resend.dev"]
    : mode === "inbox" ? [address.parse(process.env.EMAIL_TEST_TO)] : [];
  if (!recipients.length) throw new Error("Select provider or inbox.");
  for (const recipient of recipients) {
    const result = await client.emails.send({
      from, to: [recipient], ...renderEmail("WELCOME", "Email QA", origin + "/sign-in"),
    }, { idempotencyKey: "smoke/" + randomUUID(), signal: AbortSignal.timeout(8000) });
    if (result.error || !result.data?.id) throw new Error("Resend rejected this request.");
    console.log("Accepted by Resend. Check webhook events for provider ID", result.data.id);
    await new Promise(resolve => setTimeout(resolve, 600));
  }
}

main().catch(() => {
  console.error("Smoke test failed. Check mode, private configuration and provider status.");
  process.exitCode = 1;
});
