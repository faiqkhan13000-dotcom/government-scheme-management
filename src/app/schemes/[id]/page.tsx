import { TaskProgress } from "../task-progress";
import { DocumentForm } from "../document-form";
import { Upload } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ManagementForm } from "@/components/management-form";
import { CalendarDays, ChevronLeft, ChevronRight, ClipboardList, Files, Landmark, ListChecks, Pencil, Plus, Settings2, Trash2, UserRound, Users } from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { FormDialog } from "@/components/form-dialog";
import { StatusBadge, displayLabel, portalDate } from "@/components/portal";
import { getPrisma } from "@/lib/prisma";
import { taskFilters, taskPageSize } from "@/lib/monitoring";
import { canEditVisibleScheme, canManagePortfolio, editableSubmission, eligibleAssignees, visibleSchemes, visibleTasks } from "@/lib/scheme-access";
import { requireCurrentUser } from "@/lib/session";
import { deleteTask, saveSchemeAssignments } from "../actions";
import { DocumentSection } from "../document-section";
import { SchemeForm } from "../scheme-form";
import { TaskForm } from "../task-form";
import { TaskNotice } from "../task-notice";

export default async function SchemePage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ people?: string; status?: string; page?: string; added?: string; updated?: string }>;
}) {
  const user = await requireCurrentUser();
  const { id } = await params;
  const query = await searchParams;
  const filter = taskFilters.find((status) => status === query.status) ?? "ALL";
  const requestedPage = Number(query.page);
  const db = getPrisma();
  const scheme = await db.scheme.findFirst({
    where: { id, ...visibleSchemes(user) },
    include: { pendingActivities: user.role === "ADMIN" && { take: 50, orderBy: [{ dueDate: "asc" }, { id: "asc" }] } },
  });
  if (!scheme) notFound();

  const where = { schemeId: id, ...visibleTasks(user), status: filter === "ALL" ? undefined : filter };
  const canEdit = !scheme.isArchived && canEditVisibleScheme(user);
  const canAdminister = !scheme.isArchived && canManagePortfolio(user);
  const term = canAdminister && typeof query.people === "string" ? query.people.trim().slice(0, 100) : "";
  const search = term ? { OR: [{ name: { contains: term, mode: "insensitive" as const } }, { email: { contains: term, mode: "insensitive" as const } }] } : {};
  const [count, assignees, assignableUsers] = await Promise.all([
    db.task.count({ where }),
    canEdit ? db.user.findMany({ take: 100, where: { AND: [eligibleAssignees(id), search] }, select: { id: true, name: true }, orderBy: [{ name: "asc" }, { id: "asc" }] }) : [],
    canAdminister ? db.user.findMany({ where: { isActive: true, emailVerifiedAt: { not: null }, role: "USER", ...search }, take: 100, select: { id: true, name: true, email: true, role: true, schemeMemberships: { where: { schemeId: id }, select: { schemeId: true } } }, orderBy: [{ name: "asc" }, { id: "asc" }] }) : [],
  ]);
  const pages = Math.max(1, Math.ceil(count / taskPageSize));
  const page = Number.isSafeInteger(requestedPage) ? Math.min(Math.max(1, requestedPage), pages) : 1;
  const tasks = await db.task.findMany({
    where,
    skip: (page - 1) * taskPageSize,
    take: taskPageSize,
    orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }, { id: "asc" }],
    include: { assignee: { select: { name: true } } },
  });
  const taskLink = (status: string, page: number) => `/schemes/${id}?status=${status}&page=${page}#tasks`;
  const overview = [
    ["Category", scheme.category], ["Wing", scheme.wing], ["District", scheme.district],
    [scheme.ownerId && !["APPROVED", "ONGOING", "COMPLETED"].includes(scheme.status) ? "Estimated cost" : "Approved cost", `${scheme.approvedCost.toFixed(2)} PKR million`],
    ...(user.role === "ADMIN" || scheme.ownerId === user.id ? [["Focal person", scheme.focalPerson], ["Contact", scheme.focalContact]] : []),
    ["Start date", scheme.startDate?.toISOString().slice(0, 10)],
    ["Target end date", scheme.targetEndDate?.toISOString().slice(0, 10)],
  ];

  return (
    <PortalShell page="scheme" user={user} date={portalDate()} scheme={{ id, code: scheme.code }}>
      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm font-medium tracking-wide text-muted-foreground">{scheme.code}</span>
          <StatusBadge status={scheme.isArchived ? "ARCHIVED" : scheme.status} />
        </div>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <h1 className="page-title max-w-4xl flex-1 basis-80">{scheme.title}</h1>
          {!scheme.isArchived && user.role === "USER" && <FormDialog title="Add task" icon={<Plus />} variant="default" description={scheme.title}>
            <TaskForm schemeId={id} assignees={[]} selfOnly />
          </FormDialog>}
          {editableSubmission(user, scheme) && <FormDialog title="Edit scheme" wide description="Fields marked with * are required." icon={<Pencil />}>
            <SchemeForm admin={canAdminister} scheme={scheme} />
          </FormDialog>}
        </div>
        <nav className="flex flex-wrap gap-x-6 gap-y-1" aria-label="Scheme sections">
          <a className="action-link" href="#overview"><Landmark />Overview</a>
          <a className="action-link" href="#tasks"><ListChecks />Tasks</a>
          <a className="action-link" href="#documents"><Files />Documents</a>
          {scheme.pendingActivities?.length > 0 && <a className="action-link" href="#activities"><ClipboardList />Activities</a>}
          {canAdminister && <a className="action-link" href="#administration"><Settings2 />Administration</a>}
        </nav>
      </header>
      <section id="overview" className="panel">
        <div className="section-head"><h2>Scheme overview</h2></div>
        <div className="space-y-5 p-4 sm:p-6">
          <dl className="grid gap-x-5 gap-y-6 sm:grid-cols-2 xl:grid-cols-4">
            {overview.map(([label, value]) => (
              <div key={label} className="min-w-0 space-y-1">
                <dt className="text-[13px] text-muted-foreground">{label}</dt>
                <dd className="text-sm font-medium [overflow-wrap:anywhere]">{value || "—"}</dd>
              </div>
            ))}
          </dl>
          {scheme.feedback && <p className="rounded-lg bg-accent p-4 text-sm"><strong>Admin feedback</strong> {scheme.feedback}</p>}
          {scheme.submittedAt && <p className="text-sm">Submitted {scheme.submittedAt.toISOString().slice(0, 10)}</p>}
          {scheme.description && <p className="border-t pt-4 text-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{scheme.description}</p>}
        </div>
      </section>

      <section id="tasks" className="panel">
        <div className="section-head">
          <h2>Tasks</h2>
          {user.role === "USER" && <Link className="action-link" href="/tasks">All my tasks</Link>}
          {canEdit && <FormDialog title="New task" icon={<Plus />} variant="default" description={scheme.title}>
            <TaskForm schemeId={id} assignees={assignees} />
          </FormDialog>}
        </div>
        <nav className="mx-4 flex gap-5 overflow-auto border-b text-sm sm:mx-6" aria-label="Task status">
          {taskFilters.map((status) => <Link key={status} href={taskLink(status, 1)}
            aria-current={status === filter ? "page" : undefined}
            className="border-b-2 border-transparent px-1 py-3 text-xs font-semibold text-muted-foreground hover:text-primary aria-current:border-primary aria-current:text-primary">{status === "OK" ? "OK" : status.replaceAll("_", " ")}</Link>)}
        </nav>
        {tasks.length === 0 && <p className="grid justify-items-center gap-2 px-4 py-7 text-sm text-muted-foreground"><ListChecks aria-hidden="true" /> No tasks match this filter.</p>}
        <ul className="divide-y px-4 sm:px-6">
          {tasks.map((task) => <li key={task.id} className="flex flex-wrap items-start justify-between gap-3 py-5">
            <div className="min-w-0 flex-1 basis-64 space-y-2">
              {(query.added === task.id || query.updated === task.id) && (
                <TaskNotice key={task.updatedAt.toISOString()} created={query.added === task.id} />
              )}
              <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold [overflow-wrap:anywhere]">{task.title}</h3><StatusBadge status={task.dueDate && task.status !== "OK" && task.dueDate.toISOString().slice(0, 10) < new Date().toISOString().slice(0, 10) ? "OVERDUE" : task.status} /></div>
              <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
                <span className="flex items-center gap-1.5"><UserRound size={15} />{task.assignee?.name ?? "Unassigned"}</span>
                {task.dueDate && <span className="flex items-center gap-1.5"><CalendarDays size={15} /> Due {task.dueDate.toISOString().slice(0, 10)}</span>}
              </div>
              {task.description && <p className="text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">{task.description}</p>}
            </div>
            <div className="basis-full text-sm">
              <strong>{task.priority} priority</strong>
              {task.feedback && <p>Admin feedback · {task.feedback}</p>}
              {!scheme.isArchived && task.assigneeId === user.id && <TaskProgress id={task.id} status={task.status} />}
              {!scheme.isArchived && <FormDialog title="Attach task document" icon={<Upload />} description={task.title}>
                <DocumentForm url={"/api/schemes/" + id + "/documents"} operation="upload" taskId={task.id}/>
              </FormDialog>}
            </div>
            {canEdit && <div className="flex flex-wrap gap-1">
              <FormDialog title="Edit task" icon={<Pencil />} variant="ghost" description={scheme.code}>
                <TaskForm schemeId={id} task={task} assignees={assignees} />
              </FormDialog>
              <FormDialog title="Delete Task" icon={<Trash2 />} variant="ghost" description={task.title}>
                <ManagementForm action={deleteTask.bind(null, id, task.id)} submit="Delete Task" destructive>
                  <label className="flex items-start gap-2 text-sm">
                    <input type="checkbox" name="confirm" required /> Permanently delete this task from {scheme.code}. This cannot be undone.
                  </label>
                </ManagementForm>
              </FormDialog>
            </div>}
          </li>)}
        </ul>
        {pages > 1 && <nav aria-label="Task pages" className="flex flex-wrap items-center justify-center gap-3 border-t p-4 text-sm">
          {page > 1 && <Link className="action-link" href={taskLink(filter, page - 1)}><ChevronLeft />Previous</Link>}
          <span>Page {page} of {pages}</span>
          {page < pages && <Link className="action-link" href={taskLink(filter, page + 1)}>Next<ChevronRight /></Link>}
        </nav>}
      </section>

      <DocumentSection schemeId={id} canEdit={!scheme.isArchived} canDelete={canAdminister} />

      {scheme.pendingActivities?.length > 0 && <section id="activities" className="panel">
        <div className="section-head"><h2>Existing activity records</h2></div>
        <ul className="divide-y px-4 text-sm sm:px-6">
          {scheme.pendingActivities.map((activity) => (
            <li key={activity.id} className="space-y-2 py-4 [overflow-wrap:anywhere]">
              <div className="flex flex-wrap items-center gap-2"><h3 className="font-medium">{activity.title}</h3><StatusBadge status={activity.status} /></div>
              <p className="text-muted-foreground">{[activity.assignedTo, activity.dueDate?.toISOString().slice(0, 10)].filter(Boolean).join(" · ")}</p>
              {activity.description && <p className="whitespace-pre-wrap">{activity.description}</p>}
              {activity.blockerReason && <p>{activity.blockerReason}</p>}
            </li>
          ))}
        </ul>
      </section>}

      {canAdminister && <section id="administration" className="panel">
        <div className="section-head"><h2>Scheme administration</h2></div>
        <div className="flex flex-wrap gap-3 p-4 sm:p-6">
          <form className="flex w-full flex-wrap gap-2">
            <input name="people" defaultValue={term} placeholder="Search assignees by name or email" aria-label="Search assignees" className="portal-input flex-1"/>
            <button className="portal-button">Find users</button>{term && <Link className="action-link" href={"/schemes/" + id + "#administration"}>Clear</Link>}
          </form>
          <p className="w-full text-sm">Showing up to 100 matches. Search to narrow the access and task assignment lists.</p>
          {assignableUsers.length > 0 && <FormDialog title="Scheme access" icon={<Users />} description={scheme.title}>
            <ManagementForm action={saveSchemeAssignments.bind(null, id)} submit="Save assignments">
              <div className="divide-y rounded-lg border px-3">
                {assignableUsers.map((member) => <label key={member.id} className="flex cursor-pointer items-center gap-3 py-3 text-sm">
                  <input type="hidden" name="shown" value={member.id}/><input type="checkbox" name="member" value={member.id} defaultChecked={member.schemeMemberships.length > 0} />
                  <span className="min-w-0 wrap-anywhere">{member.name}<span className="block text-xs text-muted-foreground">{displayLabel(member.role)} · {member.email}</span></span>
                </label>)}
              </div>
            </ManagementForm>
          </FormDialog>}
        </div>
      </section>}
    </PortalShell>
  );
}

