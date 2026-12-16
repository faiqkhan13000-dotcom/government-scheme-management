import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    const schemeCount = await prisma.scheme.count();

    return NextResponse.json({
      status: "ok",
      database: "connected",
      schemes: schemeCount,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Health check failed:", error);
    return NextResponse.json(
      {
        status: "error",
        database: "disconnected",
        message: "Failed to connect to PostgreSQL",
      },
      { status: 500 }
    );
  }
}
