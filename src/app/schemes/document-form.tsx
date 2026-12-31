"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { FormField, selectClassName } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { useFormComplete } from "@/components/form-dialog";
import { CloudUpload, LoaderCircle } from "lucide-react";
import { fileFormat, formats, type DocumentCategory, documentCategories, maxDocumentBytes, documentSizeError, maxDocumentMB, directUploadThreshold } from "@/lib/document-categories";

async function sendDocument(endpoint: string, request: RequestInit) {
  const file = request.body;
  if (!(file instanceof File) || file.size <= directUploadThreshold) return fetch(endpoint, request);

  const url = new URL(endpoint, window.location.origin);
  url.searchParams.set("prepare", String(file.size));
  const prepare = await fetch(url, { ...request, body: null });
  if (!prepare.ok) return prepare;
  const upload = await prepare.json();
  if (!upload.direct) return fetch(endpoint, request);

  const result = await fetch(upload.url, {
    method: "PUT", body: file, headers: { "Content-Type": formats[fileFormat(file.name)!] },
    credentials: "omit", redirect: "error",
  });
  if (!result.ok) return result;
  url.searchParams.delete("prepare");
  url.searchParams.set("uploadId", upload.uploadId);
  return fetch(url, { ...request, body: null });
}

export function DocumentForm({ url, operation, category, taskId }: { taskId?: string; url: string; category?: DocumentCategory; operation: "upload" | "replace" | "delete" }) {
  const router = useRouter();
  const complete = useFormComplete();
  const [fileName, setFileName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const deleting = operation === "delete";
  const label = { upload: "Upload file", replace: "Upload replacement", delete: "Delete document" }[operation];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setNotice("");
    const form = event.currentTarget;
    const values = new FormData(form);
    let endpoint = url;
    const request: RequestInit = { method: deleting ? "DELETE" : operation === "replace" ? "PUT" : "POST" };
    if (!deleting) {
      const file = values.get("file");
      if (!(file instanceof File) || file.size === 0) { setError("Select a document to upload."); return; }
      if (file.size > maxDocumentBytes) { setError(documentSizeError); return; }
      if (!fileFormat(file.name)) {
        setError("Select a PDF, DOCX or XLSX file."); return;
      }
      if (operation === "upload") endpoint += `?${new URLSearchParams({ ...(taskId && { taskId }), category: category ?? String(values.get("category")) })}`;
      request.body = file;
      request.headers = { "Content-Type": formats[fileFormat(file.name)!], "X-Document-Filename": encodeURIComponent(file.name) };
    }

    setBusy(true);
    try {
      const result = await sendDocument(endpoint, request);
      if (!result.ok) {
        if (result.status === 413) { setError(documentSizeError); return; }
        const body = await result.json().catch(() => null);
        setError(Number(body?.statusCode) === 413 ? documentSizeError
          : body?.error ?? "The document operation could not be completed.");
        return;
      }
      form.reset();
      setFileName("");
      const message = deleting ? "Document deleted." : operation === "replace" ? "New version uploaded." : "File uploaded.";
      if (complete) complete(message);
      else setNotice(message);
      router.refresh();
    } catch {
      setError("The request did not complete. Refresh the document list before retrying.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5" aria-busy={busy}>
      {operation === "upload" && !category && <FormField label="Document type">
        <select name="category" className={`${selectClassName} min-w-0 w-full`} defaultValue="PC1" required>
          {Object.entries(documentCategories).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select>
      </FormField>}
      {deleting ? (
        <label className="flex items-center gap-2 text-sm">
          <input name="confirm" type="checkbox" required /> Remove access to this document and all its versions.
        </label>
      ) : <label className="flex min-w-0 cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-primary/50 bg-accent/50 p-6 text-center focus-within:ring-2 focus-within:ring-primary hover:bg-accent">
        <CloudUpload className="text-primary" />
        <span className="max-w-full font-medium wrap-anywhere">{fileName || "Choose a document file"}</span>
        <span className="text-xs text-muted-foreground">PDF, DOCX, XLSX · {maxDocumentMB} MB maximum</span>
        <input type="file" className="sr-only" name="file" aria-label="Document file" accept=".pdf,.docx,.xlsx" required
          onChange={(event) => {
            const file = event.target.files?.[0];
            setError(file && file.size > maxDocumentBytes ? documentSizeError : "");
            setFileName(file?.name ?? "");
          }} />
      </label>}
      {error && <p role="alert" className="feedback">{error}</p>}
      {notice && <p role="status" className="text-sm">{notice}</p>}
      <Button type="submit" disabled={busy} variant={deleting ? "destructive" : "default"}>
        {busy && <LoaderCircle className="animate-spin" aria-hidden="true" />}{busy ? (deleting ? "Deleting…" : "Uploading…") : label}
      </Button>
    </form>
  );
}
