import { Prisma, type DocumentType } from "@prisma/client";
import { Readable } from "node:stream";
import { documentCategories, fileFormat, formats } from "@/lib/document-categories";
import { DocumentError, fileDisposition, hasPdfSignature, parseByteRange, privateHeaders, readDocumentBytes, uploadedFilename, requireSameOrigin } from "@/lib/document-http";
import { openStoredDocument, prepareDocumentUpload, readStagedDocument, storeDocument } from "@/lib/document-storage";
import { getPrisma } from "@/lib/prisma";
import { canManagePortfolio, visibleSchemes, visibleDocuments, visibleTasks } from "@/lib/scheme-access";
import { getCurrentUser } from "@/lib/session";

type Actor = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

async function authenticate() {
  const user = await getCurrentUser();
  if (!user) throw new DocumentError(401, "Sign in to access scheme documents.");
  return user;
}

async function requireActiveScheme(db: Prisma.TransactionClient, user: Actor, schemeId: string) {
  const scheme = await db.scheme.findFirst({ where: { id: schemeId, ...visibleSchemes(user) }, select: { isArchived: true } });
  if (!scheme) throw new DocumentError(404, "Scheme not found.");
  if (scheme.isArchived) throw new DocumentError(409, "Archived schemes are read-only.");
}

async function lockScheme(tx: Prisma.TransactionClient, user: Actor, schemeId: string) {
  await tx.$queryRaw`SELECT "id" FROM "Scheme" WHERE "id" = ${schemeId} FOR UPDATE`;
  await requireActiveScheme(tx, user, schemeId);
}

export async function uploadSchemeDocument(request: Request, schemeId: string, documentId?: string) {
  const user = await authenticate();
  requireSameOrigin(request);

  const db = getPrisma();
  await requireActiveScheme(db, user, schemeId);
  const params = new URL(request.url).searchParams;
  const category = params.get("category");
  const taskId = params.get("taskId");
  async function checkTask(client: Prisma.TransactionClient) {
    if (taskId !== null && (documentId || !await client.task.findFirst({
      where: { id: taskId, schemeId, ...visibleTasks(user) }, select: { id: true },
    }))) throw new DocumentError(404, "Assigned task unavailable.");
  }
  await checkTask(db);
  if (!documentId && (!category || !Object.hasOwn(documentCategories, category))) {
    throw new DocumentError(400, `Choose a document type: ${Object.values(documentCategories).join(", ")}.`);
  }
  if (documentId && !(await db.document.findFirst({ where: { id: documentId, schemeId, ...visibleDocuments(user) }, select: { id: true } }))) {
    throw new DocumentError(404, "Document not found.");
  }

  const fileName = uploadedFilename(request);
  const extension = fileFormat(fileName)!;
  const mimeType = formats[extension];
  if (params.has("prepare")) {
    const upload = await prepareDocumentUpload(user.id, schemeId, Number(params.get("prepare")));
    return Response.json(upload, { headers: privateHeaders });
  }
  const uploadId = params.get("uploadId");
  const bytes = uploadId ? await readStagedDocument(user.id, schemeId, uploadId, extension) : await readDocumentBytes(request, extension);
  if (extension === "pdf" && (!bytes.subarray(-2048).includes("%%EOF") ||
      /\/(JavaScript|Launch|EmbeddedFile|OpenAction)\b/.test(bytes.toString("latin1")))) {
    throw new DocumentError(415, "Upload a complete PDF without scripts, launch actions or embedded files.");
  }
  const stored = await storeDocument(bytes, extension, mimeType);
  const metadata = { fileName, mimeType, fileSize: bytes.length, storageKey: stored.key, uploadedById: user.id };
  try {
    const result = await db.$transaction(async (tx) => {
      await lockScheme(tx, user, schemeId);
      await checkTask(tx);
      let id: string;
      let version = 1;

      if (documentId) {
        const existing = await tx.document.findFirst({
          where: { id: documentId, schemeId, ...visibleDocuments(user) },
          select: { id: true, reviewStatus: true, versions: { orderBy: { number: "desc" }, take: 1, select: { number: true } } },
        });
        if (!existing) throw new DocumentError(404, "Document not found.");
        if (!canManagePortfolio(user) && existing.reviewStatus === "APPROVED") throw new DocumentError(409, "Approved documents are locked.");
        id = existing.id;
        await tx.document.update({ where: { id }, data: { reviewStatus: "SUBMITTED", feedback: null } });
        version = (existing.versions[0]?.number ?? 1) + 1;
        await tx.documentVersion.create({ data: { documentId: id, number: version, ...metadata } });
      } else {
        const document = await tx.document.create({
          data: { schemeId, taskId, title: fileName, docType: category as DocumentType, ...metadata },
          select: { id: true },
        });
        id = document.id;
      }

      await tx.auditLog.create({ data: {
        userId: user.id, entityType: "Document", entityId: id, action: documentId ? "UPDATE" : "CREATE",
        summary: documentId ? "Document version uploaded" : "Document uploaded", changes: { schemeId, version },
      } });
      return { id, version };
    });
    return Response.json(result, { status: 201, headers: privateHeaders });
  } catch (error) {
    // With an unknown commit outcome, keep the private file so a successful commit cannot lose its bytes.
    if (error instanceof DocumentError) await stored.discard().catch(() => console.error("Unattached document could not be cleaned up."));
    throw error;
  }
}

export async function deleteSchemeDocument(request: Request, schemeId: string, id: string) {
  const user = await authenticate();
  requireSameOrigin(request);
  if (!canManagePortfolio(user)) throw new DocumentError(403, "Only administrators can delete scheme documents.");

  await getPrisma().$transaction(async (tx) => {
    await lockScheme(tx, user, schemeId);
    const removed = await tx.document.updateMany({ where: { id, schemeId, deletedAt: null }, data: { deletedAt: new Date() } });
    if (!removed.count) throw new DocumentError(404, "Document not found.");
    await tx.auditLog.create({ data: {
      userId: user.id, entityType: "Document", entityId: id, action: "DELETE",
      summary: "Document and its versions removed from scheme access", changes: { schemeId },
    } });
  });
  return new Response(null, { status: 204, headers: privateHeaders });
}

export async function serveSchemeDocument(request: Request, schemeId: string, id: string) {
  const user = await authenticate();
  const query = new URL(request.url).searchParams;
  const version = query.get("version");
  if (version !== null && (!/^[1-9]\d{0,9}$/.test(version) || Number(version) > 2147483647)) {
    throw new DocumentError(404, "Document version not found.");
  }

  const fields = { fileName: true, fileSize: true, mimeType: true, storageKey: true } as const;
  const document = await getPrisma().document.findFirst({
    where: { id, schemeId, ...visibleDocuments(user) },
    select: {
      ...fields,
      versions: { where: version === null ? undefined : { number: Number(version) }, orderBy: { number: "desc" }, take: 1, select: fields },
    },
  });
  const file = version === "1" ? document : document?.versions[0] ?? (version === null ? document : null);
  if (!file || !Object.values(formats).includes(file.mimeType)) throw new DocumentError(404, "Document not found.");
  const handle = await openStoredDocument(file.storageKey);
  if (!handle) throw new DocumentError(404, "Document not found.");

  let streaming = false;
  try {
    let size: number;
    let signature: Uint8Array;
    if (handle instanceof Uint8Array) {
      size = handle.length;
      signature = handle.subarray(0, 10);
    } else {
      const info = await handle.stat();
      if (!info.isFile()) throw new DocumentError(404, "Document not found.");
      size = info.size;
      const buffer = Buffer.alloc(10);
      const header = await handle.read(buffer, 0, buffer.length, 0);
      signature = buffer.subarray(0, header.bytesRead);
    }
    if (size !== file.fileSize || !(file.mimeType === formats.pdf ? hasPdfSignature(Buffer.from(signature)) : Buffer.from(signature).subarray(0, 4).equals(Buffer.from([80, 75, 3, 4])))) throw new DocumentError(404, "Document not found.");
    const headers = new Headers({
      ...privateHeaders,
      "Content-Type": file.mimeType,
      "Content-Disposition": fileDisposition(file.fileName, file.mimeType !== formats.pdf || query.get("download") === "1"),
      "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
      "Accept-Ranges": "bytes",
    });
    const range = parseByteRange(request.headers.get("range"), size);
    if (range === false) {
      headers.set("Content-Range", `bytes */${size}`);
      return new Response(null, { status: 416, headers });
    }
    const start = range?.start ?? 0;
    const end = range?.end ?? size - 1;
    headers.set("Content-Length", String(end - start + 1));
    if (range) headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
    if (request.method === "HEAD") return new Response(null, { status: range ? 206 : 200, headers });

    if (handle instanceof Uint8Array) return new Response(handle.slice(start, end + 1), { status: range ? 206 : 200, headers });
    const stream = handle.createReadStream({ start, end, autoClose: true });
    const response = new Response(Readable.toWeb(stream) as ReadableStream<Uint8Array>, { status: range ? 206 : 200, headers });
    streaming = true;
    return response;
  } finally {
    if (!streaming && !(handle instanceof Uint8Array)) await handle.close();
  }
}
