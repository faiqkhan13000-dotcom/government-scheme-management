import Link from "next/link";
import { Clock3, Flag, FolderKanban, Plus, Wallet } from "lucide-react";
import { Prisma } from "@prisma/client";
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
const count = new Intl.NumberFormat("en-GB");

export default async function HomePage({ searchParams }: {
  searchParams: Promise<{ archived?: string; view?: string; section?: string }>;
}) {
  const user = await requireCurrentUser();
  const query = await searchParams;
  const archived = query.archived === "1";
  const section = query.section && Object.hasOwn(shortcuts, query.section) ? query.section as Shortcut : null;
  const page = section ?? (archived ? "archive" : query.view === "schemes" ? "schemes" : "dashboard");
  const schemes = await getPrisma().scheme.findMany({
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

  const totalCost = schemes.reduce((sum, scheme) => sum.plus(scheme.approvedCost), new Prisma.Decimal(0));
  const stats = [
    { label: "Total schemes", value: count.format(schemes.length), icon: FolderKanban, color: "bg-emerald-50 text-emerald-700" },
    { label: "Approved cost", value: totalCost.toFixed(2).replace(/\B(?=(\d{3})+\.)/g, ","), unit: "PKR M", icon: Wallet, color: "bg-blue-50 text-blue-700" },
    { label: "Milestones", value: count.format(schemes.reduce((sum, s) => sum + s._count.milestones, 0)), icon: Flag, color: "bg-violet-50 text-violet-700" },
    { label: "Pending tasks", value: count.format(schemes.reduce((sum, s) => sum + s._count.tasks, 0)), icon: Clock3, color: "bg-amber-50 text-amber-700" },
  ];
  const add = canManagePortfolio(user) && !archived && !section &&
    <Link href="/schemes/new" className={buttonVariants()}><Plus aria-hidden="true" /> Add scheme</Link>;
  const title = section ? shortcuts[section] : archived ? "Archived schemes" : "Schemes";
  const anchor = section === "tasks" ? "#tasks" : section ? `#documents-${section}` : "";

  return (
    <PortalShell page={page} user={user} date={portalDate()}>
      {page === "dashboard" ? (
        <>
          <header className="landscape">
            <div className="relative space-y-4">
              <div>
                <h1 className="page-title text-[#103f32]">Dashboard</h1>
                <p className="mt-1.5 text-sm text-[#39584e] sm:text-[15px]">Overview of your development schemes.</p>
              </div>
              {add}
            </div>
          </header>
          <dl className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4" aria-label="Scheme totals">
            {stats.map(({ label, value, unit, icon: Icon, color }) => (
              <div key={label} className="panel flex min-w-0 flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-3 sm:p-4 2xl:gap-4 2xl:p-5">
                <dt className="contents">
                  <span className={`grid size-10 shrink-0 place-items-center rounded-xl sm:size-11 2xl:size-12 ${color}`}><Icon size={23} strokeWidth={1.8} aria-hidden="true" /></span>
                  <span className="sr-only">{label}</span>
                </dt>
                <dd className="min-w-0 space-y-1">
                  <span aria-hidden="true" className="block text-[13px] font-medium text-muted-foreground sm:text-sm">{label}</span>
                  <span className="flex flex-wrap items-baseline gap-x-1.5 text-2xl font-semibold leading-tight tracking-tight tabular-nums [overflow-wrap:anywhere] 2xl:text-[29px]">
                    {value} {unit && <span className="text-xs font-medium tracking-normal text-muted-foreground">{unit}</span>}
                  </span>
                </dd>
              </div>
            ))}
          </dl>
        </>
      ) : (
        <PageTitle title={title} subtitle={section
          ? (section === "tasks" ? "Select a scheme to view its tasks." : `Select a scheme to view its ${title} documents.`)
          : archived ? "Archived schemes are available for review in read-only mode." : "Browse and open your development schemes."}>
          {add}
        </PageTitle>
      )}
      <SchemeRegister key={page + archived} archived={archived} anchor={anchor} rows={schemes.map((scheme) => ({
        id: scheme.id, code: scheme.code, title: scheme.title, category: scheme.category, district: scheme.district, wing: scheme.wing,
        cost: scheme.approvedCost.toFixed(2), status: scheme.status, milestones: scheme._count.milestones,
        tasks: scheme._count.tasks, activities: scheme._count.pendingActivities,
      }))} />
    </PortalShell>
  );
}
