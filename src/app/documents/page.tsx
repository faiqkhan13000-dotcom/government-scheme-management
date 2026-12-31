import Link from "next/link";
import { documentCategories, documentPath, type DocumentCategory } from "@/lib/document-categories";
import { PortalShell } from "@/components/portal-shell";
import { PageTitle, portalDate } from "@/components/portal";
import { Pager, offsetFor } from "@/components/pager";
import { getPrisma } from "@/lib/prisma";
import { visibleDocuments } from "@/lib/scheme-access";
import { requireCurrentUser } from "@/lib/session";
import { DocumentList, documentQuery } from "../schemes/document-section";

export default async function Documents({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const user = await requireCurrentUser();
  const skip = offsetFor((await searchParams).page);
  const list = await getPrisma().document.findMany({
    where: visibleDocuments(user), skip, take: 26,
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    select: { ...documentQuery.select, scheme: { select: { code: true, id: true, isArchived: true } } },
  });
  return <PortalShell page="files" user={user} date={portalDate()}>
    <PageTitle title={user.role === "ADMIN" ? "Document reviews" : "My documents"} subtitle="Upload supporting files from a scheme or an assigned task.">
      <Link className="portal-button" href="/?view=schemes">Choose scheme</Link>
    </PageTitle>
    {user.role === "USER" && <nav className="flex flex-wrap gap-2" aria-label="Document categories">
      {(Object.keys(documentCategories) as DocumentCategory[]).map(category =>
        <Link className="portal-input" key={category} href={documentPath(category)}>{documentCategories[category]}</Link>)}
    </nav>}
    {list.slice(0,25).map(({ scheme, ...document }) => <section className="panel px-5" key={document.id}>
      <Link className="action-link mt-4" href={"/schemes/" + scheme.id + "#documents"}>{scheme.code} · {document.docType}</Link>
      <DocumentList schemeId={scheme.id} canEdit={!scheme.isArchived} canDelete={!scheme.isArchived && user.role === "ADMIN"} documents={[document]}/>
    </section>)}
    {!list.length && <p className="panel p-6">No documents uploaded yet.</p>}
    <Pager skip={skip} more={list.length > 25} path="/documents"/>
  </PortalShell>;
}
