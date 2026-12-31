import { requireCurrentUser } from "@/lib/session";
import { visibleDocuments } from "@/lib/scheme-access";
import { ManagementForm } from "@/components/management-form";
import { reviewDocument } from "./review";
import { StatusBadge } from "@/components/portal";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { Download, Eye, ChevronRight, Folder, History, Replace, Trash2, Upload } from "lucide-react";
import { FormDialog } from "@/components/form-dialog";
import { type DocumentCategory, documentCategories, documentPath, isDocumentCategory, maxDocumentMB } from "@/lib/document-categories";
import { getPrisma } from "@/lib/prisma";
import { DocumentForm } from "./document-form";

const versionFields = {
  fileName: true,
  mimeType: true,
  createdAt: true,
  uploadedBy: { select: { name: true } },
} as const;

type Version = { number: number; fileName: string; mimeType: string; createdAt: Date; uploadedBy: { name: string } | null };
const formatDate = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Asia/Karachi" });

function VersionDetails({ version, url, title }: { version: Version; url: string; title?: string }) {
  const endpoint = `${url}?version=${version.number}`;
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 text-sm">
      <div className="min-w-0 flex-1 basis-64 space-y-1 [overflow-wrap:anywhere]">
        {title && <h3 className="font-semibold">{title}</h3>}
        {version.fileName !== title && <p className="font-medium">{version.fileName}</p>}
        <p className="text-muted-foreground">Version {version.number} · <time dateTime={version.createdAt.toISOString()}>{formatDate.format(version.createdAt)}</time> · {version.uploadedBy?.name ?? "Uploader unavailable"}</p>
      </div>
      {version.mimeType !== "application/pdf" && <a className="action-link" href={endpoint + "&download=1"}>Download file</a>}
      {version.mimeType === "application/pdf" && <div className="flex flex-wrap gap-x-4 gap-y-2">
        <a className="action-link" href={endpoint} target="_blank" rel="noopener noreferrer"><Eye aria-hidden="true" />Preview PDF</a>
        <a className="action-link" href={`${endpoint}&download=1`}><Download aria-hidden="true" />Download PDF</a>
      </div>}
    </div>
  );
}

type SectionProps = { schemeId: string; canEdit: boolean; canDelete: boolean };

export async function DocumentSection({ schemeId, canEdit, canDelete }: SectionProps) {
  const scope = visibleDocuments(await requireCurrentUser());
  const counts = await getPrisma().document.groupBy({
    by: ["docType"],
    where: { schemeId, ...scope },
    _count: true,
  });
  const categories = Object.keys(documentCategories) as DocumentCategory[];
  const legacyTypes = counts.filter(({ docType }) => !isDocumentCategory(docType));

  return (
    <section id="documents" aria-label="Documents" className="panel">
      <div className="section-head">
        <h2>Documents</h2>
        {canEdit && <FormDialog title="Upload document" variant="default" icon={<Upload />} description={`Upload a PDF, DOCX or XLSX of up to ${maxDocumentMB} MB to this scheme.`}>
          <DocumentForm url={`/api/schemes/${encodeURIComponent(schemeId)}/documents`} operation="upload" />
        </FormDialog>}
      </div>
      <nav aria-label="Document categories" className="grid gap-3 p-4 sm:grid-cols-2 sm:p-6 xl:grid-cols-4">
        {categories.map((category) => {
          const count = counts.find(({ docType }) => docType === category)?._count ?? 0;
          return (
            <Link key={category} id={`documents-${category}`} href={documentPath(category, schemeId)}
              className="group flex items-center gap-3 rounded-lg border p-4 transition-colors hover:border-primary/50 hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-primary">
              <Folder className="size-6 shrink-0 fill-accent text-primary" aria-hidden="true" />
              <div className="flex-1">
                <h3 className="font-semibold">{documentCategories[category]}</h3>
                <p className="text-sm text-muted-foreground">{count} {count === 1 ? "document" : "documents"}</p>
              </div>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
            </Link>
          );
        })}
      </nav>
      {legacyTypes.length > 0 && <section className="border-t p-4 sm:px-6">
        <h3 id="documents-OTHER" className="font-semibold">Other Documents</h3>
        <DocumentList schemeId={schemeId} canEdit={canEdit} canDelete={canDelete}
          documents={await getPrisma().document.findMany({
            where: { schemeId, ...scope, docType: { in: legacyTypes.map(({ docType }) => docType) } },
            take: 25, ...documentQuery,
          })} />
      </section>}
    </section>
  );
}

export const documentQuery = {
  select: {
    ...versionFields, id: true, title: true, feedback: true, reviewStatus: true, taskId: true, docType: true,
    versions: { take: 50, select: { ...versionFields, number: true }, orderBy: { number: "desc" } },
  },
  orderBy: [{ createdAt: "desc" }, { id: "asc" }],
} as const satisfies Prisma.DocumentFindManyArgs;

type DocumentItem = Prisma.DocumentGetPayload<typeof documentQuery>;

export function DocumentList({ schemeId, canEdit, canDelete, documents }: SectionProps & { documents: DocumentItem[] }) {
  const url = `/api/schemes/${encodeURIComponent(schemeId)}/documents`;
  return (
    <ul className="divide-y">
      {documents.map((document) => {
        const [latest, ...prior] = [...document.versions, { ...document, number: 1 }];
        const itemUrl = `${url}/${encodeURIComponent(document.id)}`;
        return (
          <li key={document.id} className="space-y-2 py-4">
            <VersionDetails title={document.title} version={latest} url={itemUrl} />
            <div className="flex flex-wrap items-center gap-x-3">
              <StatusBadge status={document.reviewStatus}/>
              {document.taskId && <span className="text-xs">Task attachment</span>}
              {document.feedback && <p className="w-full text-sm wrap-anywhere">Review · {document.feedback}</p>}
              {canDelete && document.reviewStatus === "SUBMITTED" && <FormDialog title="Review document" icon={<Eye />} description={document.title}>
                <ManagementForm action={reviewDocument.bind(null, document.id, latest.number)} submit="Submit decision">
                  <select className="portal-input" aria-label="Decision" name="status" required defaultValue="">
                    <option value="" disabled>Choose decision</option><option value="APPROVED">Approve</option><option value="REJECTED">Reject</option>
                  </select>
                  <textarea className="portal-input w-full" name="feedback" maxLength={2000} placeholder="Feedback for uploader" aria-label="Feedback"/>
                </ManagementForm>
              </FormDialog>}
              {canEdit && (canDelete || document.reviewStatus !== "APPROVED") && <FormDialog title="Replace file" icon={<Replace />} description={document.title} variant="ghost">
                <DocumentForm url={itemUrl} operation="replace" />
              </FormDialog>}
              {canDelete && <FormDialog title="Delete document" icon={<Trash2 />} variant="destructive" description={document.title}>
                <DocumentForm url={itemUrl} operation="delete" />
              </FormDialog>}
            </div>
            {prior.length > 0 && <details>
              <summary className="disclosure"><History size={16} /> Version history ({prior.length})</summary>
              <ul className="mt-3 divide-y rounded-lg border bg-muted/40 px-4">
                {prior.map((version) => <li key={version.number} className="py-3"><VersionDetails version={version} url={itemUrl} /></li>)}
              </ul>
            </details>}
          </li>
        );
      })}
    </ul>
  );
}
