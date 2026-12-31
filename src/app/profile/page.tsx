import Link from "next/link";
import { revalidatePath } from "next/cache";
import { PortalShell } from "@/components/portal-shell";
import { PageTitle, portalDate } from "@/components/portal";
import { ManagementForm } from "@/components/management-form";
import { requireCurrentUser } from "@/lib/session";
import { getPrisma } from "@/lib/prisma";

async function saveProfile(_state: string, data: FormData) {
  "use server";
  const user = await requireCurrentUser();
  const name = String(data.get("name") ?? "").trim();
  if (!name || name.length > 120 || /[<>\p{C}]/u.test(name)) return "Enter a valid full name.";
  await getPrisma().$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${user.id} FOR UPDATE`;
    const snapshot = await tx.user.findUniqueOrThrow({ where: { id: user.id, isActive: true }, select: { updatedAt: true } });
    // Profile metadata does not rotate credentials or change permissions.
    await tx.user.update({ where: { id: user.id }, data: { name, updatedAt: snapshot.updatedAt } });
    await tx.auditLog.create({ data: { userId: user.id, entityType: "User", entityId: user.id, action: "UPDATE", summary: "Profile name updated" } });
  });
  revalidatePath("/profile");
  return "";
}

export default async function Profile() {
  const user = await requireCurrentUser();
  const profile = await getPrisma().user.findUniqueOrThrow({ where: { id: user.id }, select: { email: true, createdAt: true } });
  return <PortalShell page="profile" user={user} date={portalDate()}>
    <PageTitle title="Profile settings" subtitle={profile.email + " · " + user.role + " · Joined " + profile.createdAt.toISOString().slice(0, 10)} />
    <section className="panel max-w-xl space-y-6 p-6">
      <ManagementForm action={saveProfile} submit="Save profile">
        <label>Full name<input className="portal-input mt-2 w-full" name="name" defaultValue={user.name} required maxLength={120}/></label>
      </ManagementForm>
      <Link className="action-link" href="/account/forgot-password">Reset password</Link>
    </section>
  </PortalShell>;
}
