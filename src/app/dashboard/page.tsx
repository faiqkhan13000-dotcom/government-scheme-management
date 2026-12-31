import { requireCurrentUser } from "@/lib/session";
import { redirect } from "next/navigation";
import { SchemeList, type SchemeQuery } from "../scheme-list";

export default async function UserDashboard({ searchParams }: { searchParams: Promise<SchemeQuery> }) {
  const user = await requireCurrentUser();
  if (user.role === "ADMIN") redirect("/admin");
  return <SchemeList user={user} query={await searchParams} dashboard />;
}
