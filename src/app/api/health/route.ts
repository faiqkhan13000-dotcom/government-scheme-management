import { NextResponse } from "next/server";
import { getPrisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    await getPrisma().scheme.findFirst({ select: { id: true } });

    return NextResponse.json(
      { status: "ok", database: "connected", timestamp: new Date().toISOString() },
      { headers }
    );
  } catch {
    console.error("Health check could not read the scheme table.");
    return NextResponse.json(
      {
        status: "error",
        database: "unavailable",
      },
      { status: 503, headers }
    );
  }
}
