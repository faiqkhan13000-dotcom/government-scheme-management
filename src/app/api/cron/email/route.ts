import { timingSafeEqual } from "node:crypto";
import { drain } from "@/lib/email/delivery";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32) return new Response(null, { status: 503 });
  const expected = Buffer.from("Bearer " + secret);
  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return new Response(null, { status: 401 });
  try {
    return Response.json({ processed: await drain() }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    console.error("Email worker unavailable.");
    return new Response(null, { status: 503 });
  }
}
