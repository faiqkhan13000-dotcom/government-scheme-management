import { z } from "zod";
import { invite } from "../src/lib/email/accounts";
import { address, sendingConfig } from "../src/lib/email/config";
import { getPrisma } from "../src/lib/prisma";

async function main() {
  const email = address.parse(process.argv[2]);
  const name = z.string().trim().min(1).max(120).regex(/^[^\p{C}<>]+$/u).parse(process.argv[3]);
  sendingConfig();
  await invite(email, name);
  console.log("Invitation queued for delivery.");
}

main().catch(() => {
  console.error("Invitation failed. Check sender configuration, email, name, account eligibility and request limits.");
  process.exitCode = 1;
}).finally(() => getPrisma().$disconnect());
