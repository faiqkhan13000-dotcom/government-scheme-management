import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Upload } from "lucide-react";
import { DocumentForm } from "@/app/schemes/document-form";
import { DocumentList, documentQuery } from "@/app/schemes/document-section";
import { FormDialog } from "@/components/form-dialog";
import { PageTitle, portalDate } from "@/components/portal";
import { PortalShell } from "@/components/portal-shell";
import { documentCategories, documentPath, isDocumentCategory, maxDocumentMB } from "@/lib/document-categories";
import { getPrisma } from "@/lib/prisma";
import { canEditVisibleScheme, canManagePortfolio, visibleSchemes } from "@/lib/scheme-access";
import { requireCurrentUser } from "@/lib/session";

export default async function DocumentsPage({ params, searchParams }: {
  params: Promise<{ category: string }>;
  searchParams: Promise<{ schemeId?: string }>;
}) {
  const user = await requireCurrentUser();
  const { category } = await params;
  const { schemeId } = await searchParams;
  if (!isDocumentCategory(category) || (schemeId !== undefined && (typeof schemeId !== "string" || !schemeId))) {
    notFound();
  }

  const filter = { docType: category, deletedAt: null };
  const schemes = await getPrisma().scheme.findMany({
    where: {
      ...visibleSchemes(user),
      ...(schemeId ? { id: schemeId } : { isArchived: false, documents: { some: filter } }),
    },
    select: {
      id: true, code: true, title: true, isArchived: true,
      documents: { where: filter, ...documentQuery },
    },
    orderBy: { code: "asc" },
  });
  const scheme = schemeId ? schemes[0] : undefined;
  if (schemeId && !scheme) notFound();
  const label = documentCategories[category];

  return (
    <PortalShell page={category} user={user} date={portalDate()}
      scheme={scheme && { id: scheme.id, code: scheme.code, archived: scheme.isArchived }}>
      {scheme && <Link href={`/schemes/${scheme.id}#documents`} className="action-link">
        <ArrowLeft aria-hidden="true" />Back to scheme documents
      </Link>}
      <PageTitle title={label} subtitle={scheme ? `${scheme.code} · ${scheme.title}` : "All active schemes"}>
        {scheme && !scheme.isArchived && canEditVisibleScheme(user) && (
          <FormDialog title="Upload document" variant="default" icon={<Upload />}
            description={`Upload a PDF of up to ${maxDocumentMB} MB to ${scheme.code} · ${label}.`}>
            <DocumentForm url={`/api/schemes/${encodeURIComponent(scheme.id)}/documents`} operation="upload" category={category} />
          </FormDialog>
        )}
      </PageTitle>
      {schemes.map((item) => (
        <section key={item.id} className="panel" aria-label={item.code}>
          {!scheme && <div className="section-head">
            <h2><Link className="hover:text-primary hover:underline" href={documentPath(category, item.id)}>
              {item.code} · {item.title}
            </Link></h2>
          </div>}
          <div className="px-4 sm:px-6">
            {item.documents.length === 0 && <p className="py-6 text-sm text-muted-foreground">No documents uploaded in this category.</p>}
            <DocumentList schemeId={item.id} documents={item.documents}
              canEdit={!item.isArchived && canEditVisibleScheme(user)}
              canDelete={!item.isArchived && canManagePortfolio(user)} />
          </div>
        </section>
      ))}
      {schemes.length === 0 && <p className="panel p-6 text-sm text-muted-foreground">No documents in this category for your active schemes.</p>}
    </PortalShell>
  );
}
