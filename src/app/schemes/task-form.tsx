import { TaskStatus, type Task } from "@prisma/client";
import { FormField, selectClassName } from "@/components/form-field";
import { ManagementForm } from "@/components/management-form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { saveTask } from "./actions";

export function TaskForm({ schemeId, task, assignees }: {
  schemeId: string;
  task?: Task & { assignee: { name: string } | null };
  assignees: { id: string; name: string }[];
}) {
  const oldAssigneeId = task?.assigneeId;

  return (
    <ManagementForm action={saveTask.bind(null, schemeId, task?.id ?? null)} submit={task ? "Save task" : "Add task"}>
      <FormField label="Task title"><Input name="title" defaultValue={task?.title} maxLength={255} required /></FormField>
      <FormField label="Description"><Textarea name="description" defaultValue={task?.description ?? ""} maxLength={5000} /></FormField>
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField label="Status">
          <select name="status" className={selectClassName} defaultValue={task?.status ?? TaskStatus.PENDING}>
            <option value={TaskStatus.PENDING}>PENDING</option>
            <option value={TaskStatus.OK}>OK</option>
          </select>
        </FormField>
        <FormField label="Due date"><Input name="dueDate" type="date" defaultValue={task?.dueDate?.toISOString().slice(0, 10)} /></FormField>
        <FormField label="Assignee">
          <select name="assigneeId" className={selectClassName} defaultValue={oldAssigneeId ?? ""}>
            <option value="">Unassigned</option>
            {oldAssigneeId && !assignees.some(({ id }) => id === oldAssigneeId) && (
              <option value={oldAssigneeId}>{task?.assignee?.name ?? "Previous assignee"}</option>
            )}
            {assignees.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </FormField>
      </div>
    </ManagementForm>
  );
}
