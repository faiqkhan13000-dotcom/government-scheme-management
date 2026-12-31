import { getCurrentUser } from "@/lib/session";
import { getPrisma } from "@/lib/prisma";
import { offsetFor } from "@/components/pager";

const options = { "Cache-Control": "private, no-store" };

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const actor = await getCurrentUser();
  if (!actor) return new Response(null, { status: 401, headers: options });
  if (actor.role !== "ADMIN") return new Response(null, { status: 403, headers: options });
  const skip = offsetFor(new URL(request.url).searchParams.get("page") ?? undefined);
  const records = await getPrisma().auditLog.findMany({
    skip, take: 26, orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    select: { id: true, userId: true, action: true, summary: true, entityType: true, entityId: true, createdAt: true },
  });
  return Response.json({ records: records.slice(0, 25), more: records.length > 25 }, { headers: options });
}
