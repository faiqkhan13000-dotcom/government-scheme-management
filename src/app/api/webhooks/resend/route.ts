import { limitedText } from "@/lib/email/body";
import { Resend } from "resend";
import { z } from "zod";
import { getPrisma } from "@/lib/prisma";

const eventSchema = z.object({
  type: z.string().regex(/^email\.[a-z_]{1,48}$/),
  created_at: z.iso.datetime({ offset: true }),
  data: z.object({ email_id: z.string().min(1).max(160) }),
});

export async function POST(request: Request) {
  const webhookSecret = process.env.RESEND_WEBHOOK_SECRET;
  const key = process.env.RESEND_API_KEY;
  if (!webhookSecret?.startsWith("whsec_") || webhookSecret.length < 32 || !key) return new Response(null, { status: 503 });
  const id = request.headers.get("svix-id") ?? "";
  const timestamp = request.headers.get("svix-timestamp") ?? "";
  const signature = request.headers.get("svix-signature") ?? "";
  if (!id || id.length > 160 || !timestamp || !signature) return new Response(null, { status: 400 });
  const body = await limitedText(request, 262144);
  if (body === null) return new Response(null, { status: 413 });
  let payload;
  try {
    payload = new Resend(key).webhooks.verify({ payload: body, headers: { id, timestamp, signature }, webhookSecret });
  } catch {
    return new Response(null, { status: 400 });
  }
  const result = eventSchema.safeParse(payload);
  if (!result.success) return new Response(null, { status: 204 });
  const event = result.data;
  try {
    await getPrisma().emailEvent.createMany({
      data: [{ id, type: event.type, providerId: event.data.email_id, occurredAt: new Date(event.created_at) }],
      skipDuplicates: true,
    });
    return new Response(null, { status: 204 });
  } catch {
    console.error("Email event persistence failed.");
    return new Response(null, { status: 503 });
  }
}
