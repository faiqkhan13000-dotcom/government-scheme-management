import Link from "next/link";
import { Plus, Search, SlidersHorizontal } from "lucide-react";
import { PageTitle, portalDate } from "@/components/portal";
import { PortalShell } from "@/components/portal-shell";
import { buttonVariants } from "@/components/ui/button";
import { getPrisma } from "@/lib/prisma";
import { canManagePortfolio, visibleTasks, visibleSchemes } from "@/lib/scheme-access";
import type { requireCurrentUser } from "@/lib/session";
import { offsetFor, Pager } from "@/components/pager";
import { SchemeRegister } from "./scheme-register";

export type SchemeQuery = { sort?: string; category?: string; order?: string; page?: string; q?: string; view?: string; section?: string };

export async function SchemeList({ user, query, dashboard = false }: {
  user: Awaited<ReturnType<typeof requireCurrentUser>>;
  query: SchemeQuery;
  dashboard?: boolean;
}) {
  const page = dashboard ? "dashboard" : "schemes";
  const canDelete = canManagePortfolio(user);
  const db = getPrisma();
  const skip = offsetFor(query.page);
  const term = typeof query.q === "string" ? query.q.trim().slice(0, 120) : "";
  const category = typeof query.category === "string" ? query.category.trim().slice(0, 120) : "";
  const sort = ["code", "title", "category", "approvedCost", "status", "createdAt"].find(key => key === query.sort) ?? (dashboard ? "title" : "code");
  const order = query.order === "desc" ? "desc" : "asc";
  const schemes = await db.scheme.findMany({
    where: {
      isArchived: false, ...visibleSchemes(user), category: category || undefined,
      ...(term && { AND: [{ OR: ["code", "title", "category", "wing", "district"].map(field => ({ [field]: { contains: term, mode: "insensitive" } })) }] }),
    },
    skip, take: 26, orderBy: [{ [sort]: order }, { id: "asc" }],
    include: {
      _count: { select: {
        milestones: true, pendingActivities: user.role === "ADMIN",
        tasks: { where: { ...visibleTasks(user), status: { not: "OK" } } },
      } },
    },
  });
  const totals = canDelete ? await db.task.groupBy({
    by: ["schemeId"], where: { schemeId: { in: schemes.map(s => s.id) } }, _count: true,
  }) : [];
  const taskCounts = new Map(totals.map(row => [row.schemeId, row._count]));
  const path = dashboard ? "/dashboard?" + new URLSearchParams({ q: term, category, sort, order }) : "/?" + new URLSearchParams({ view: "schemes", q: term, sort, order, category });

  const filters = <>
        <input className="portal-input" defaultValue={category} name="category" aria-label="Category" placeholder="Exact category"/>
        <select className="portal-input" name="sort" defaultValue={sort} aria-label="Sort schemes">
          <option value="code">Scheme code</option><option value="title">Scheme name</option><option value="category">Category</option>
          <option value="approvedCost">Cost</option><option value="status">Status</option><option value="createdAt">Created</option>
        </select>
        <select className="portal-input" name="order" aria-label="Order" defaultValue={order}><option value="asc">Ascending</option><option value="desc">Descending</option></select>
  </>;

  return (
    <PortalShell page={page} user={user} date={portalDate()}>
      {dashboard ? <header className="landscape">
        <div className="relative">
          <h1 className="page-title text-[#103f32]">Dashboard</h1>
          <p className="mt-1.5 mb-4 text-sm text-[#39584e] sm:text-[15px]">Overview of your development schemes.</p>
          <Link href="/schemes/new" className={buttonVariants()}><Plus /> Add scheme</Link>
        </div>
      </header> : <>
      <PageTitle title={user.role === "ADMIN" ? "Schemes" : "My schemes"}
        subtitle="Open a scheme to view its status, tasks and documents.">
        <Link href="/schemes/new" className={buttonVariants()}><Plus /> Add scheme</Link>
      </PageTitle>
      </>}
      <section className={dashboard ? "panel" : undefined}>
        <form className={dashboard ? "section-head" : "flex flex-wrap gap-2"}>
          {dashboard ? <h2>Development schemes</h2> : <>
            <input type="hidden" name="view" value="schemes"/>
          </>}
          <div className={dashboard ? "flex min-w-0 flex-wrap items-center gap-3" : "contents"}>
            <div className="relative min-w-0 flex-1 basis-44">
              <input type="search" className="portal-input w-full pr-10" name="q" aria-label="Search schemes" defaultValue={term}
                placeholder={dashboard ? "Search schemes…" : "Search title, code, district or department"}/>
              {dashboard && <button className="absolute inset-y-0 right-0 grid w-10 place-items-center text-muted-foreground" aria-label="Search"><Search size={18}/></button>}
            </div>
            {dashboard ? <details className="relative ml-auto">
              <summary className="portal-input flex cursor-pointer items-center gap-2"><SlidersHorizontal size={17}/>Filters</summary>
              <div className="panel absolute right-0 z-10 mt-2 grid w-56 gap-3 p-4 shadow-lg">
                {filters}
                <button className="portal-button">Apply filters</button>
              </div>
            </details> : <>{filters}<button className="portal-button">Search</button></>}
            {(term || category || (dashboard && (sort !== "title" || order !== "asc"))) &&
              <Link className="action-link" href={dashboard ? "/dashboard" : "/?view=schemes"}>Clear</Link>}
          </div>
        </form>
      <SchemeRegister dashboard={dashboard} canDelete={canDelete} rows={schemes.slice(0, 25).map((scheme) => ({
        id: scheme.id, status: scheme.status, code: scheme.code, title: scheme.title, category: scheme.category, district: scheme.district, wing: scheme.wing,
        cost: scheme.approvedCost.toFixed(2), milestones: scheme._count.milestones,
        taskCount: taskCounts.get(scheme.id) ?? 0, tasks: scheme._count.tasks, activities: scheme._count.pendingActivities,
      }))} />
      </section>
      <Pager skip={skip} more={schemes.length > 25} path={path}/>
    </PortalShell>
  );
}
