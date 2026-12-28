import { spawnSync } from "node:child_process";
import { getPrisma } from "../src/lib/prisma";

function pooler(name: "DATABASE_URL" | "DIRECT_URL", port: string) {
  const value = process.env[name]?.trim();
  const url = value && URL.canParse(value) ? new URL(value) : null;
  if (!url || !/^postgres(ql)?:$/.test(url.protocol) ||
      !url.hostname.endsWith(".pooler.supabase.com") || url.port !== port ||
      !url.username.includes(".") || !url.password || url.pathname !== "/postgres" ||
      url.searchParams.get("sslmode") !== "require" || url.searchParams.has("host")) {
    throw new Error(`Check ${name} in .env.production. Expected a Supabase pooler URL on port ${port} with sslmode=require.`);
  }
  return url;
}

async function main() {
  const action = process.argv[2];
  const runtime = pooler("DATABASE_URL", "6543");
  if (action === "check") {
    const db = getPrisma();
    try {
      await db.scheme.findFirst({ select: { id: true } });
      console.log("Supabase connection verified. Scheme table is readable.");
    } catch {
      throw new Error("Cannot read Scheme. Check the runtime credentials and migration status.");
    } finally {
      await db.$disconnect();
    }
    return;
  }

  if (action !== "status" && action !== "deploy") throw new Error("Unknown migration command.");
  const session = pooler("DIRECT_URL", "5432");
  if (runtime.username.split(".").at(-1) !== session.username.split(".").at(-1)) {
    throw new Error("The two URLs must reference the same Supabase project.");
  }
  const result = spawnSync("prisma", ["migrate", action], {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: session.href },
  });
  process.exitCode = result.status ?? 1;
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
