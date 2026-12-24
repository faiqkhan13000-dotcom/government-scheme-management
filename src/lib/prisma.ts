import { PrismaClient } from "@prisma/client";
import { z } from "zod";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

const databaseUrl = z.url({ protocol: /^postgres(?:ql)?$/ });
let prisma = globalForPrisma.prisma;

export function getPrisma() {
  if (prisma) return prisma;

  const result = databaseUrl.safeParse(process.env.DATABASE_URL);
  if (!result.success) {
    throw new Error("Set DATABASE_URL to a valid PostgreSQL connection URL.");
  }

  prisma = new PrismaClient({
    datasourceUrl: result.data,
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

  if (process.env.NODE_ENV !== "production") {
    globalForPrisma.prisma = prisma;
  }

  return prisma;
}
