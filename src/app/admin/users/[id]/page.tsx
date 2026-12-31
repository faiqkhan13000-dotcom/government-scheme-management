import Link from "next/link";
import { assignAccess } from "../actions";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { getPrisma } from "@/lib/prisma";
import { PortalShell } from "@/components/portal-shell";
import { PageTitle, portalDate } from "@/components/portal";
import { ManagementForm } from "@/components/management-form";
import { manageAccount } from "../actions";
import { offsetFor, Pager } from "@/components/pager";

export default async function UserDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ page?: string }> }) {
  const actor = await requireAdmin();
  const { id } = await params;
  const skip = offsetFor((await searchParams).page);
  const db = getPrisma();
  const person = await db.user.findUnique({ where: { id }, select: {
    name: true, email: true, role: true, isActive: true, emailVerifiedAt: true, createdAt: true,
    auditLogs: { orderBy: { createdAt: "desc" }, take: 8, select: { id: true, summary: true, createdAt: true } },
    emailJobs: { orderBy: { createdAt: "desc" }, take: 6, select: { id: true, kind: true, acceptedAt: true, failure: true, providerId: true } },
  } });
  if (!person) notFound();
  const [schemes, tasks, documents, events] = await Promise.all([
    db.scheme.findMany({ where: { OR: [{ ownerId: id }, { memberships: { some: { userId: id } } }] }, skip, take: 26, orderBy: { code: "asc" }, select: { id: true, title: true } }),
    db.task.findMany({ where: { assigneeId: id }, skip, take: 26, orderBy: { id: "desc" }, select: { id: true, title: true, schemeId: true } }),
    db.document.findMany({ where: { uploadedById: id, deletedAt: null }, skip, take: 26, orderBy: { id: "desc" }, select: { id: true, title: true, schemeId: true } }),
    db.emailEvent.findMany({ where: { providerId: { in: person.emailJobs.flatMap(j => j.providerId ? [j.providerId] : []) } }, orderBy: { occurredAt: "desc" }, take: 50, select: { providerId: true, type: true } }),
  ]);
  const groups = [
    { title: "Schemes", items: schemes.map(s => [s.title, "/schemes/" + s.id]) },
    { title: "Tasks", items: tasks.map(t => [t.title, "/schemes/" + t.schemeId + "#tasks"]) },
    { title: "Documents", items: documents.map(d => [d.title, "/api/schemes/" + d.schemeId + "/documents/" + d.id + "?download=1"]) },
  ];
  return <PortalShell page="people" user={actor} date={portalDate()}>
    <Link href="/admin/users" className="action-link">All users</Link>
    <PageTitle title={person.name} subtitle={person.email + " · Registered " + person.createdAt.toISOString().slice(0,10)} />
    <div className="grid gap-5 lg:grid-cols-2">
      {actor.id !== id && <section className="panel space-y-4 p-6"><h2 className="font-semibold">Account access</h2>
        <ManagementForm action={manageAccount.bind(null, id)} submit="Update account">
          <input type="hidden" name="operation" value="save"/>
          <select className="portal-input" name="role" defaultValue={person.role} aria-label="Role"><option>USER</option><option>ADMIN</option></select>
          <label className="block"><input name="active" type="checkbox" defaultChecked={person.isActive}/> Active account</label>
          <label className="block"><input type="checkbox" required name="confirm"/> Confirm access change and sign out existing sessions</label>
        </ManagementForm>
        {person.emailVerifiedAt && person.isActive && <ManagementForm action={manageAccount.bind(null, id)} submit="Email password reset">
          <input type="hidden" name="operation" value="reset"/>
          <label><input type="checkbox" required name="confirm"/> Send a reset link to the registered email</label>
        </ManagementForm>}
      </section>}
      <section className="panel"><div className="section-head"><h2>Account activity</h2>{person.emailVerifiedAt ? "Verified" : "Unverified"} · {person.isActive ? "Active" : "Inactive"}</div>
        {person.auditLogs.map(row => <div key={row.id} className="portal-row">{row.summary}<small>{row.createdAt.toISOString().slice(0,10)}</small></div>)}
        {person.emailJobs.map(job => <div key={job.id} className="portal-row">{job.kind}<small>{events.find(e => e.providerId === job.providerId)?.type ?? (job.acceptedAt ? "Accepted" : job.failure ?? "Queued")}</small></div>)}
      </section>
    </div>
    {person.role === "USER" && person.emailVerifiedAt && person.isActive && (
      <section className="panel p-6">
        <ManagementForm action={assignAccess.bind(null, id)} submit="Assign scheme">
          <label>Scheme code<input className="portal-input ml-3" name="code" maxLength={50} required placeholder="Enter exact code"/></label>
          <Link className="action-link" href="/?view=schemes">Browse available schemes</Link>
        </ManagementForm>
      </section>
    )}
    <Link className="action-link" href={"/tasks?user=" + id}>View assigned tasks</Link>
    <div className="grid gap-4 xl:grid-cols-3">{groups.map(group => <section key={group.title} className="panel">
      <div className="section-head"><h2>{group.title}</h2></div>
      {group.items.slice(0, 25).map(([title, href]) => <Link key={title + href} className="portal-row hover:bg-accent" href={href}>{title}</Link>)}
      {!group.items.length && <p className="p-4">No records on this page.</p>}
    </section>)}</div>
    <Pager skip={skip} more={groups.some(g => g.items.length > 25)} path={"/admin/users/" + id}/>
  </PortalShell>;
}
