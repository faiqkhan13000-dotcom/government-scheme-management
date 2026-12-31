import { StatusBadge } from "@/components/portal";
import { ChevronRight, Trash2 } from "lucide-react";
import Link from "next/link";
import { FormDialog } from "@/components/form-dialog";
import { ManagementForm } from "@/components/management-form";
import { deleteScheme } from "./schemes/actions";

type Row = {
  id: string; status: string; code: string; title: string; category: string; cost: string;
  wing: string | null; district: string | null; milestones: number; tasks: number; taskCount: number; activities: number;
};

export function SchemeRegister({ rows, canDelete, dashboard = false }: { dashboard?: boolean; rows: Row[]; canDelete: boolean }) {
  if (!rows.length) return <p className={dashboard ? "p-6 text-sm" : "panel p-6 text-sm"}>No matching schemes on this page.</p>;
  return <section aria-label="Scheme register" className={dashboard ? "overflow-x-auto" : "panel overflow-x-auto"}>
    <table className="portal-table">
      <thead><tr>{(dashboard ? ["Scheme name", "Category", "Approved cost (PKR M)", "Milestones", "Pending tasks"] : ["Scheme name", "Category", "Cost (PKR M)", "Status", "Milestones", "Open tasks", ...(canDelete ? ["Activities"] : []), "Actions"]).map(title => <th key={title}>{title}</th>)}</tr></thead>
      <tbody>{rows.map(scheme => <tr key={scheme.id} className={dashboard ? "relative hover:bg-accent/50 focus-within:bg-accent/50" : "hover:bg-accent/50"}>
        <td data-label="Scheme name" className="min-w-56 max-w-96 whitespace-normal wrap-anywhere">
          <Link className={dashboard ? "font-semibold text-primary hover:underline after:absolute after:inset-0" : "font-semibold text-primary hover:underline"} href={"/schemes/" + scheme.id}>{scheme.title}</Link>
          <p className="mt-1 text-xs text-muted-foreground">{[scheme.code, scheme.district, scheme.wing].filter(Boolean).join(" · ")}</p>
        </td>
        <td data-label="Category">{scheme.category}</td><td data-label={dashboard ? "Approved cost (PKR M)" : "Cost (PKR M)"}>{scheme.cost}</td>
        {!dashboard && <td data-label="Status"><StatusBadge status={scheme.status}/></td>}
        <td data-label="Milestones">{scheme.milestones}</td><td data-label="Pending tasks">{scheme.tasks}</td>
        {canDelete && <td data-label="Activities">{scheme.activities ?? "—"}</td>}
        {!dashboard && <td data-label="">
                  {canDelete ? (
                    <FormDialog title="Delete Scheme" icon={<Trash2 className="text-destructive" />} iconOnly
                      variant="ghost" description={`${scheme.code} · ${scheme.title}`}>
                      <ManagementForm action={deleteScheme.bind(null, scheme.id, scheme.taskCount)} submit="Delete Scheme" destructive>
                        <p className="text-sm">
                          {scheme.taskCount === 0
                            ? "This scheme has no tasks."
                            : `All ${scheme.taskCount} related ${scheme.taskCount === 1 ? "task" : "tasks"} will be permanently deleted, including completed tasks.`}
                          {" "}Deletion is permanent.
                        </p>
                        <label className="flex items-start gap-2 text-sm">
                          <input type="checkbox" name="confirm" required /> Permanently delete {scheme.code} and its related records.
                        </label>
                      </ManagementForm>
                    </FormDialog>
                  ) : <ChevronRight size={17} className="text-muted-foreground" aria-hidden="true" />}
        </td>}
      </tr>)}</tbody>
    </table>
  </section>;
}
