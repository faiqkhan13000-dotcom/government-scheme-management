import { createSession } from "@/lib/session";
import { emailTokenSecret } from "@/lib/email/tokens";
import { scheduleDelivery } from "@/lib/email/schedule";
import { limitedText } from "@/lib/email/body";
import { isIP } from "node:net";
import { accountRequest, unavailable } from "@/lib/email/accounts";
import { appOrigin, sendingConfig } from "@/lib/email/config";

function reply(message: string, status: number) {
  return Response.json({ message }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  try {
    if (request.headers.get("origin") !== appOrigin() ||
        request.headers.get("content-type")?.split(";")[0] !== "application/json") {
      return reply("Request rejected.", 403);
    }
    if (!request.body) return reply("Missing input.", 400);
    const body = await limitedText(request, 4096);
    if (body === null) return reply("Request too large.", 413);
    let data;
    try {
      data = JSON.parse(body);
    } catch {
      return reply("Invalid input.", 400);
    }
    if (["resend-otp", "signup", "forgot-password", "resend-verification", "register"].includes(data?.flow)) {
      sendingConfig();
      emailTokenSecret();
    }
    const forwarded = process.env.VERCEL === "1" ? request.headers.get("x-vercel-forwarded-for") : null;
    const result = await accountRequest(data, forwarded && isIP(forwarded) ? forwarded : "shared");
    if ("userId" in result && typeof result.userId === "string" && "startedAt" in result && result.startedAt instanceof Date) {
      await createSession(result.userId, result.startedAt);
    }
    if ("queued" in result && result.queued) scheduleDelivery();
    if ("challenge" in result) return Response.json({ message: result.message, challenge: result.challenge }, { headers: { "Cache-Control": "no-store" } });
    return reply(result.message, result.status);
  } catch {
    console.error("Account request unavailable.");
    return reply(unavailable, 503);
  }
}
