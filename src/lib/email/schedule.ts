import { after } from "next/server";
import { drain } from "./delivery";

// Fast path after commit. Scheduled delivery covers retries and worker restarts.
export function scheduleDelivery() {
  if (process.env.EMAIL_CRON_ONLY === "1") return;
  try {
    after(() => drain(3).then(() => undefined).catch(() => {
      console.error("Background delivery deferred to scheduler.");
    }));
  } catch {
    console.error("Could not schedule background delivery. Job retained for cron.");
  }
}
