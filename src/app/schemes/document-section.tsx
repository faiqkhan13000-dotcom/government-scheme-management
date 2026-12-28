import { Badge } from "@/components/ui/badge";
import { Download, Eye, FileText, History, Replace, Trash2, Upload } from "lucide-react";
import { FormDialog } from "@/components/form-dialog";
import { documentCategories, maxDocumentMiB } from "@/lib/document-categories";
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
        {title && <h4 className="font-semibold">{title}</h4>}
        {version.fileName !== title && <p className="font-medium">{version.fileName}</p>}
        <p className="text-muted-foreground">Version {version.number} · <time dateTime={version.createdAt.toISOString()}>{formatDate.format(version.createdAt)}</time> · {version.uploadedBy?.name ?? "Uploader unavailable"}</p>
      </div>
      {version.mimeType === "application/pdf" && <div className="flex flex-wrap gap-x-4 gap-y-2">
        <a className="action-link" href={endpoint} target="_blank" rel="noopener noreferrer"><Eye aria-hidden="true" />Preview PDF</a>
        <a className="action-link" href={`${endpoint}&download=1`}><Download aria-hidden="true" />Download PDF</a>
      </div>}
    </div>
  );
}

export async function DocumentSection({ schemeId, canEdit, canDelete }: { schemeId: string; canEdit: boolean; canDelete: boolean }) {
  const url = `/api/schemes/${encodeURIComponent(schemeId)}/documents`;
  const documents = await getPrisma().document.findMany({
    where: { schemeId, deletedAt: null },
    select: {
      ...versionFields, id: true, title: true, docType: true,
      versions: { select: { ...versionFields, number: true }, orderBy: { number: "desc" } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
  });

  const sections: { type: string; label: string; items: typeof documents }[] = Object.entries(documentCategories).map(([type, label]) => ({
    type, label, items: documents.filter((document) => document.docType === type),
  }));
  const legacy = documents.filter((document) => !Object.hasOwn(documentCategories, document.docType));
  if (legacy.length) sections.push({ type: "OTHER", label: "Other Documents", items: legacy });

  return (
    <section id="documents" aria-label="Documents" className="panel">
      <div className="section-head">
        <h2>Documents</h2>
        {canEdit && <FormDialog title="Upload document" variant="default" icon={<Upload />} description={`Upload a PDF of up to ${maxDocumentMiB} MiB to this scheme.`}>
          <DocumentForm url={url} operation="upload" />
        </FormDialog>}
      </div>
      <div className="divide-y">
        {sections.map(({ type, label, items }) => (
          <section key={type} aria-labelledby={`documents-${type}`} className="px-4 py-5 sm:px-6">
            <header className="flex items-center gap-2">
              <FileText size={18} className="text-primary" aria-hidden="true" />
              <h3 id={`documents-${type}`} className="scroll-mt-6 text-base font-semibold target:underline target:underline-offset-4">{label}</h3>
              <Badge variant="secondary">{items.length}</Badge>
            </header>
            {items.length === 0 && <p className="mt-2 pl-[26px] text-sm text-muted-foreground">No documents uploaded in this section.</p>}
            <ul className="divide-y">
              {items.map((document) => {
                const [latest, ...prior] = [...document.versions, { ...document, number: 1 }];
                const itemUrl = `${url}/${encodeURIComponent(document.id)}`;
                return (
                  <li key={document.id} className="space-y-2 py-4 last:pb-0 sm:pl-[26px]">
                    <VersionDetails title={document.title} version={latest} url={itemUrl} />
                    <div className="flex flex-wrap items-center gap-x-3">
                      {canEdit && <FormDialog title="Replace PDF" icon={<Replace />} description={document.title} variant="ghost">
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
          </section>
        ))}
      </div>
    </section>
  );
}
