import Link from "next/link";
import { Plus } from "lucide-react";
import { PageTitle, portalDate } from "@/components/portal";
import { PortalShell, type Shortcut } from "@/components/portal-shell";
import { buttonVariants } from "@/components/ui/button";
import { documentCategories } from "@/lib/document-categories";
import { getPrisma } from "@/lib/prisma";
import { canManagePortfolio, visibleSchemes } from "@/lib/scheme-access";
import { requireCurrentUser } from "@/lib/session";
import { SchemeRegister } from "./scheme-register";

export const dynamic = "force-dynamic";

const shortcuts = { tasks: "Tasks", ...documentCategories };

export default async function HomePage({ searchParams }: {
  searchParams: Promise<{ archived?: string; view?: string; section?: string }>;
}) {
  const user = await requireCurrentUser();
  const query = await searchParams;
  const archived = query.archived === "1";
  const section = query.section && Object.hasOwn(shortcuts, query.section) ? query.section as Shortcut : null;
  const page = section ?? (archived ? "archive" : query.view === "schemes" ? "schemes" : "dashboard");
  const canDelete = canManagePortfolio(user) && !archived && !section;
  const db = getPrisma();
  const schemes = await db.scheme.findMany({
    where: { isArchived: archived, ...visibleSchemes(user) },
    orderBy: { code: "asc" },
    include: {
      _count: {
        select: {
          milestones: true,
          pendingActivities: true,
          tasks: { where: { status: "PENDING" } },
        },
      },
    },
  });

  // The register shows pending tasks, but deletion also removes completed tasks.
  const totals = canDelete ? await db.task.groupBy({
    by: ["schemeId"], where: { scheme: { isArchived: false } }, _count: true,
  }) : [];
  const taskCounts = new Map(totals.map((row) => [row.schemeId, row._count]));

  const add = canManagePortfolio(user) && !archived && !section &&
    <Link href="/schemes/new" className={buttonVariants()}><Plus aria-hidden="true" /> Add scheme</Link>;
  const title = section ? shortcuts[section] : archived ? "Archived schemes" : "Schemes";
  const anchor = section === "tasks" ? "#tasks" : section ? `#documents-${section}` : "";

  return (
    <PortalShell page={page} user={user} date={portalDate()}>
      {page === "dashboard" ? (
        <header className="landscape">
          <div className="relative space-y-4">
            <div>
              <h1 className="page-title text-[#103f32]">Dashboard</h1>
              <p className="mt-1.5 text-sm text-[#39584e] sm:text-[15px]">Overview of your development schemes.</p>
            </div>
            {add}
          </div>
        </header>
      ) : (
        <PageTitle title={title} subtitle={section
          ? (section === "tasks" ? "Select a scheme to view its tasks." : `Select a scheme to view its ${title} documents.`)
          : archived ? "Archived schemes are available for review in read-only mode." : "Browse and open your development schemes."}>
          {add}
        </PageTitle>
      )}
      <SchemeRegister key={page + archived} archived={archived} anchor={anchor} canDelete={canDelete} rows={schemes.map((scheme) => ({
        id: scheme.id, code: scheme.code, title: scheme.title, category: scheme.category, district: scheme.district, wing: scheme.wing,
        cost: scheme.approvedCost.toFixed(2), milestones: scheme._count.milestones,
        taskCount: taskCounts.get(scheme.id) ?? 0, tasks: scheme._count.tasks, activities: scheme._count.pendingActivities,
      }))} />
    </PortalShell>
  );
}
