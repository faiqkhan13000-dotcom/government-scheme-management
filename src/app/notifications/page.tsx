import { revalidatePath } from "next/cache";
import { PortalShell } from "@/components/portal-shell";
import { PageTitle, portalDate } from "@/components/portal";
import { Pager, offsetFor } from "@/components/pager";
import { requireCurrentUser } from "@/lib/session";
import { getPrisma } from "@/lib/prisma";

async function markRead() {
  "use server";
  const user = await requireCurrentUser();
  await getPrisma().notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
  revalidatePath("/notifications");
}

export default async function Notifications({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const user = await requireCurrentUser();
  const skip = offsetFor((await searchParams).page);
  const list = await getPrisma().notification.findMany({ where: { userId: user.id }, orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip, take: 26 });
  return <PortalShell page="notifications" user={user} date={portalDate()}>
    <PageTitle title="Notifications"><form action={markRead}><button className="action-link">Mark all as read</button></form></PageTitle>
    <section className="panel">
      {list.slice(0, 25).map(n => <div className={"portal-row " + (n.readAt ? "" : "bg-accent font-semibold")} key={n.id}>{n.message}<small>{n.createdAt.toISOString().slice(0, 10)}</small></div>)}
      {!list.length && <p className="p-6">No updates yet.</p>}
    </section>
    <Pager skip={skip} more={list.length > 25} path="/notifications"/>
  </PortalShell>;
}
