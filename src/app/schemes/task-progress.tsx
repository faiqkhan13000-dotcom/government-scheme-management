import { TaskStatus } from "@prisma/client";
import { ManagementForm } from "@/components/management-form";
import { updateProgress } from "./actions";

export function TaskProgress({ id, status }: { id: string; status: TaskStatus }) {
  return <ManagementForm action={updateProgress.bind(null, id)} submit="Save progress">
    <label>Progress <select className="portal-input" name="status" defaultValue={status}>
      {status === "OVERDUE" && <option disabled value="OVERDUE">Overdue</option>}
      <option value="PENDING">Pending</option>
      <option value="IN_PROGRESS">In progress</option>
      <option value="OK">OK</option>
    </select></label>
  </ManagementForm>;
}
