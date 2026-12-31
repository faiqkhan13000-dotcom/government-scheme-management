import Link from "next/link";
import { ArrowUpRight, Plus } from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { StatusBadge, portalDate } from "@/components/portal";
import { getPrisma } from "@/lib/prisma";
import { visibleTasks, visibleSchemes, visibleDocuments } from "@/lib/scheme-access";
import type { requireCurrentUser } from "@/lib/session";

export async function Overview({ user }: { user: Awaited<ReturnType<typeof requireCurrentUser>> }) {
  const admin = user.role === "ADMIN";
  const db = getPrisma();
  const schemes = { ...visibleSchemes(user), isArchived: false };
  const tasks = { ...visibleTasks(user), scheme: schemes };
  const [people, schemesCount, taskCount, completed, overdue, documents, recent, deadlines, activity, updates, account] = await Promise.all([
    admin ? db.user.groupBy({ by: ["isActive"], _count: { _all: true, emailVerifiedAt: true } }) : [],
    db.scheme.count({ where: schemes }),
    db.task.count({ where: tasks }),
    admin ? 0 : db.task.count({ where: { ...tasks, status: "OK" } }),
    admin ? 0 : db.task.count({ where: { ...tasks, status: { not: "OK" }, OR: [
      { dueDate: { lt: new Date(new Date().toISOString().slice(0, 10)) } }, { status: "OVERDUE" },
    ] } }),
    db.document.count({ where: visibleDocuments(user) }),
    db.scheme.findMany({ where: schemes, orderBy: { updatedAt: "desc" }, take: 5, select: { id: true, code: true, title: true, status: true } }),
    db.task.findMany({ where: { ...tasks, status: { not: "OK" } }, orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }], take: 5,
      select: { id: true, title: true, schemeId: true, dueDate: true, priority: true } }),
    db.auditLog.findMany({ where: admin ? {} : { userId: user.id }, orderBy: { createdAt: "desc" }, take: 6,
      select: { id: true, summary: true, createdAt: true, user: { select: { name: true } } } }),
    db.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 4 }),
    db.user.findUniqueOrThrow({ where: { id: user.id }, select: { email: true, designation: true, wing: true } }),
  ]);
  const total = people.reduce((n, row) => n + row._count._all, 0);
  const verified = people.reduce((n, row) => n + row._count.emailVerifiedAt, 0);
  const active = people.find(row => row.isActive)?._count._all ?? 0;
  type Metric = [string, number, string];
  const metrics: Metric[] = [
    ...(admin ? [
      ["Registered users", total, "/admin/users"], ["Verified users", verified, "/admin/users?filter=verified"],
      ["Unverified users", total - verified, "/admin/users?filter=unverified"], ["Active users", active, "/admin/users?filter=active"],
    ] satisfies Metric[] : []),
    [admin ? "Active schemes" : "My schemes", schemesCount, "/?view=schemes"],
    [admin ? "Active scheme tasks" : "Assigned tasks", taskCount, "/tasks"],
    ...(!admin ? [["Pending tasks", taskCount - completed, "/tasks?filter=open"], ["Completed tasks", completed, "/tasks?filter=done"], ["Overdue tasks", overdue, "/tasks?filter=late"]] satisfies Metric[] : []),
    ["Uploaded documents", documents, "/documents"],
  ];
  return <PortalShell page="dashboard" user={user} date={portalDate()}>
    <header className="landscape">
      <div className="relative space-y-4">
        <h1 className="page-title text-[#103f32]">{admin ? "Admin Dashboard" : "My Dashboard"}</h1>
        <p className="text-sm text-[#39584e]">Welcome, {user.name}</p>
        <Link className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white" href="/schemes/new"><Plus size={17}/>Add scheme</Link>
      </div>
    </header>
    <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Overview">
      {metrics.map(([label, value, href]) => <Link href={href} key={label} className="panel group p-4 hover:border-primary sm:p-5">
        <div className="flex justify-between gap-2 text-sm text-muted-foreground">{label}<ArrowUpRight size={16} className="hidden text-primary sm:block"/></div>
        <div className="mt-2 text-3xl font-semibold tabular-nums">{value}</div>
      </Link>)}
    </section>
    {admin && <Link href="/admin/users" className="action-link">Manage accounts and assignments</Link>}
    <div className="grid gap-5 xl:grid-cols-2">
      <section className="panel"><div className="section-head"><h2>Recent schemes</h2><Link href="/?view=schemes" className="action-link">View all</Link></div>
        {recent.map(row => <Link className="portal-row hover:bg-accent" key={row.id} href={"/schemes/" + row.id}><div><small>{row.code}</small><h3>{row.title}</h3></div><StatusBadge status={row.status}/></Link>)}
        {!recent.length && <p className="p-5 text-sm">No schemes assigned yet</p>}
      </section>
      <section className="panel"><div className="section-head"><h2>Upcoming deadlines</h2><Link href="/tasks" className="action-link">All tasks</Link></div>
        {deadlines.map(task => <Link key={task.id} className="portal-row hover:bg-accent" href={"/schemes/" + task.schemeId + "#tasks"}>
          <div><small>{task.priority} priority</small><h3>{task.title}</h3></div>
          <span className="text-sm">{task.dueDate?.toISOString().slice(0, 10) ?? "No due date"}</span></Link>)}
        {!deadlines.length && <p className="p-5 text-sm">No open tasks.</p>}
      </section>
      <section className="panel"><div className="section-head"><h2>Recent activity</h2>{admin && <a className="action-link" href="/api/admin/activity" download="activity.json">Download activity</a>}</div>
        {activity.map(log => <div className="portal-row" key={log.id}><div><small>{log.user?.name ?? "System"}</small><h3>{log.summary}</h3></div><small>{log.createdAt.toISOString().slice(0, 10)}</small></div>)}
        {!activity.length && <p className="p-5 text-sm">No activity yet.</p>}
      </section>
      <section className="panel"><div className="section-head"><h2>Notifications</h2><Link className="action-link" href="/notifications">View all</Link></div>
        {updates.map(note => <div key={note.id} className="portal-row">{note.message}</div>)}
        {!updates.length && <p className="p-5 text-sm">You’re up to date.</p>}
        <Link href="/profile" className="portal-row bg-accent"><div><small>{account.designation ?? user.role} · {account.wing ?? "Profile"}</small><h3>{account.email}</h3></div>Settings</Link>
      </section>
    </div>
  </PortalShell>;
}
