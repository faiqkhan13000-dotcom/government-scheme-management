import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requireAdmin } from "@/lib/admin";
import { PortalShell } from "@/components/portal-shell";
import { PageTitle, portalDate } from "@/components/portal";
import { Pager, offsetFor } from "@/components/pager";
import { getPrisma } from "@/lib/prisma";

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string; filter?: string }> }) {
  const actor = await requireAdmin();
  const query = await searchParams;
  const term = typeof query.q === "string" ? query.q.trim().slice(0, 100) : "";
  const filter = String(query.filter ?? "");
  const skip = offsetFor(query.page);
  const where: Prisma.UserWhereInput = {
    ...(term && { OR: [{ name: { contains: term, mode: "insensitive" } }, { email: { contains: term, mode: "insensitive" } }] }),
    emailVerifiedAt: filter === "verified" ? { not: null } : filter === "unverified" ? null : undefined,
    isActive: filter === "active" ? true : filter === "inactive" ? false : undefined,
  };
  const rows = await getPrisma().user.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip, take: 26,
    select: { id: true, name: true, email: true, role: true, createdAt: true, emailVerifiedAt: true, isActive: true,
      _count: { select: { schemeMemberships: true, assignedTasks: true, documents: { where: { deletedAt: null } } } },
    },
  });
  return <PortalShell user={actor} date={portalDate()} page="people">
    <PageTitle title="User management" subtitle="Search accounts and manage access to the portal."/>
    <form className="flex flex-wrap gap-3">
      <input className="portal-input min-w-0 flex-1 basis-60" aria-label="Search users" name="q" placeholder="Search name or email" defaultValue={term}/>
      <select className="portal-input" name="filter" aria-label="Account filter" defaultValue={filter}>
        <option value="">All accounts</option>
        {["verified", "unverified", "active", "inactive"].map(key => <option value={key} key={key}>{key[0].toUpperCase() + key.slice(1)}</option>)}
      </select>
      <button className="portal-button">Search</button>
    </form>
    <div className="panel overflow-x-auto">
      <table className="portal-table"><thead><tr>{["Name & email", "User ID", "Registered", "Verification", "Status", "Schemes", "Tasks", "Files", "Actions"].map(col => <th key={col}>{col}</th>)}</tr></thead>
        <tbody>{rows.slice(0, 25).map(row => <tr key={row.id}>
          <td data-label="Name & email"><strong>{row.name}</strong> · {row.role}<br/>{row.email}</td><td data-label="User ID">{row.id}</td><td data-label="Registration date">{row.createdAt.toISOString().slice(0, 10)}</td>
          <td data-label="Verification">{row.emailVerifiedAt ? "Verified" : "Unverified"}</td><td data-label="Account">{row.isActive ? "Active" : "Inactive"}</td>
          <td data-label="Assigned schemes">{row._count.schemeMemberships}</td><td data-label="Assigned tasks">{row._count.assignedTasks}</td><td data-label="Documents">{row._count.documents}</td>
          <td data-label=""><Link href={"/admin/users/" + row.id} className="action-link">Manage</Link></td>
        </tr>)}</tbody></table>
      {!rows.length && <p className="p-6">No accounts match your search.</p>}
    </div>
    <Pager skip={skip} more={rows.length > 25} path={"/admin/users?" + new URLSearchParams({ q: term, filter })}/>
  </PortalShell>;
}
