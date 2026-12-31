import Link from "next/link";
import { PortalShell } from "@/components/portal-shell";
import { PageTitle, portalDate, StatusBadge } from "@/components/portal";
import { offsetFor, Pager } from "@/components/pager";
import { requireCurrentUser } from "@/lib/session";
import { getPrisma } from "@/lib/prisma";
import { visibleSchemes, visibleTasks } from "@/lib/scheme-access";
import { TaskProgress } from "../schemes/task-progress";

export default async function Tasks({ searchParams }: { searchParams: Promise<{ page?: string; filter?: string; user?: string }> }) {
  const user = await requireCurrentUser();
  const admin = user.role === "ADMIN";
  const query = await searchParams;
  const skip = offsetFor(query.page);
  const filter = String(query.filter ?? "");
  const target = admin && typeof query.user === "string" ? query.user.slice(0, 120) : "";
  const db = getPrisma();
  const rows = await db.task.findMany({
    where: { ...visibleTasks(user), scheme: { ...visibleSchemes(user), isArchived: false },
      ...(target && { assigneeId: target }),
      status: filter === "done" ? "OK" : ["open", "late"].includes(filter) ? { not: "OK" } : undefined,
      ...(filter === "late" && { OR: [{ dueDate: { lt: new Date(new Date().toISOString().slice(0, 10)) } }, { status: "OVERDUE" }] }),
    },
    skip, take: 26, orderBy: [{ dueDate: "asc" }, { id: "desc" }],
    include: { scheme: { select: { code: true, title: true } }, assignee: { select: { name: true } } },
  });
  return <PortalShell page="tasks" user={user} date={portalDate()}>
    <PageTitle title={admin ? "Task management" : "My tasks"} subtitle={admin ? "Open a scheme to create tasks, assign work and review progress." : "Keep your assignments up to date and attach files from the scheme."}>
      {admin && <Link href="/?view=schemes" className="portal-button">Choose scheme</Link>}
    </PageTitle>
    <nav className="flex flex-wrap gap-2">{[["", "All tasks"], ["open", "Pending"], ["late", "Overdue"], ["done", "Completed"]].map(([key, label]) =>
      <Link key={key} className={filter === key ? "portal-button" : "portal-input"} href={"/tasks?" + new URLSearchParams({ filter: key, user: target })}>{label}</Link>)}</nav>
    <section className="panel">
      {rows.slice(0, 25).map(task => <article key={task.id} className="space-y-3 border-b p-5 last:border-b-0">
        <div className="flex flex-wrap justify-between gap-3">
          <Link className="action-link" href={"/schemes/" + task.schemeId + "#tasks"}>{task.scheme.code} · {task.scheme.title}</Link>
          <StatusBadge status={task.dueDate && task.dueDate.toISOString().slice(0,10) < new Date().toISOString().slice(0,10) && task.status !== "OK" ? "OVERDUE" : task.status}/>
        </div>
        <h2 className="text-lg font-semibold wrap-anywhere">{task.title}</h2>
        <div className="text-sm text-muted-foreground">{task.priority} priority · {task.dueDate ? "Due " + task.dueDate.toISOString().slice(0, 10) : "No due date"} · {task.assignee?.name ?? "Unassigned"}</div>
        <p className="text-sm wrap-anywhere">{task.description}</p>
        {task.feedback && <p className="rounded-lg bg-accent p-3 text-sm">Admin feedback · {task.feedback}</p>}
        {task.assigneeId === user.id && <TaskProgress id={task.id} status={task.status}/>}
      </article>)}
      {!rows.length && <p className="p-6">No tasks match this filter.</p>}
    </section>
    <Pager skip={skip} more={rows.length > 25} path={"/tasks?" + new URLSearchParams({ filter, user: target })}/>
  </PortalShell>;
}
