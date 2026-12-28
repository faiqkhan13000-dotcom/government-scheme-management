import { PrismaClient } from "@prisma/client";
import { z } from "zod";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

const databaseUrl = z
  .url({ protocol: /^postgres(?:ql)?$/ })
  .refine((value) => {
    try {
      const parsed = new URL(value);
      return Boolean(parsed.hostname || parsed.searchParams.get("host"));
    } catch {
      return false;
    }
  });

export class DatabaseConfigError extends Error {
  constructor(message = "Set DATABASE_URL to a valid PostgreSQL connection URL.") {
    super(message);
    this.name = "DatabaseConfigError";
  }
}

let prisma = globalForPrisma.prisma;

export function getPrisma() {
  if (prisma) return prisma;

  const rawUrl = process.env.DATABASE_URL?.trim();
  const result = databaseUrl.safeParse(rawUrl);
  if (!result.success) {
    throw new DatabaseConfigError();
  }

  const url = new URL(result.data);
  if (url.hostname.endsWith(".pooler.supabase.com") || url.hostname.endsWith(".supabase.co")) {
    url.searchParams.set("sslmode", "require");
    if (url.port === "6543") {
      url.searchParams.set("pgbouncer", "true");
      if (!url.searchParams.has("connection_limit")) url.searchParams.set("connection_limit", "1");
    }
  }

  prisma = new PrismaClient({
    datasourceUrl: url.href,
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

  if (process.env.NODE_ENV !== "production") {
    globalForPrisma.prisma = prisma;
  }

  return prisma;
}
