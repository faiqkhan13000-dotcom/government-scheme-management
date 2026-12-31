import { redirect } from "next/navigation";
import { documentPath, isDocumentCategory } from "@/lib/document-categories";
import { requireCurrentUser } from "@/lib/session";
import { SchemeList, type SchemeQuery } from "./scheme-list";

export default async function HomePage({ searchParams }: { searchParams: Promise<SchemeQuery> }) {
  const user = await requireCurrentUser();
  const query = await searchParams;
  if (query.section && isDocumentCategory(query.section)) redirect(documentPath(query.section));
  if (query.section === "tasks") redirect("/tasks");
  if (query.view !== "schemes") redirect(user.role === "ADMIN" ? "/admin" : "/dashboard");
  return <SchemeList user={user} query={query} />;
}
