import { requireCurrentUser } from "./session";
import { notFound } from "next/navigation";

export async function requireAdmin() {
  const actor = await requireCurrentUser();
  if (actor.role !== "ADMIN") notFound();
  return actor;
}
