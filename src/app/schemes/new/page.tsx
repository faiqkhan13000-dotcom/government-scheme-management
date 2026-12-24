import { notFound } from "next/navigation";
import { PortalShell } from "@/components/portal-shell";
import { PageTitle, portalDate } from "@/components/portal";
import { canManagePortfolio } from "@/lib/scheme-access";
import { requireCurrentUser } from "@/lib/session";
import { SchemeForm } from "../scheme-form";

export const metadata = { title: "Add scheme" };

export default async function NewSchemePage() {
  const user = await requireCurrentUser();
  if (!canManagePortfolio(user)) notFound();
  return (
    <PortalShell user={user} page="new" date={portalDate()}>
      <div className="mx-auto max-w-4xl space-y-6">
        <PageTitle title="Add scheme" subtitle="Fields marked with * are required." />
        <div className="panel p-5 sm:p-7"><SchemeForm /></div>
      </div>
    </PortalShell>
  );
}
