import { requireAdmin } from "@/lib/admin";
import { Overview } from "../overview";

export default async function AdminDashboard() {
  return <Overview user={await requireAdmin()} />;
}
