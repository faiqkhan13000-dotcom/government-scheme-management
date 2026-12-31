import { drain } from "../src/lib/email/delivery";
import { getPrisma } from "../src/lib/prisma";

drain().then(processed => console.info("Email jobs processed", processed)).catch(() => {
  console.error("Email worker failed. Check database and email configuration.");
  process.exitCode = 1;
}).finally(() => getPrisma().$disconnect());
