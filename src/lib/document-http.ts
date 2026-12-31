import { fileFormat, formats, maxDocumentBytes, documentSizeError } from "@/lib/document-categories";

export class DocumentError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export const privateHeaders = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Resource-Policy": "same-origin",
};

export function documentErrorResponse(error: unknown) {
  if (error instanceof DocumentError) {
    return Response.json({ error: error.message }, { status: error.status, headers: privateHeaders });
  }
  console.error("Scheme document operation failed.");
  return Response.json({ error: "The document operation could not be completed." }, { status: 500, headers: privateHeaders });
}

export function requireSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const location = new URL(request.url);
  const host = request.headers.get("host") ?? location.host;
  const expected = process.env.DOCUMENT_APP_ORIGIN || `${location.protocol}//${host}`;
  if (!origin || origin !== expected) throw new DocumentError(403, "This request is not from the application origin.");
}

function safeFilename(header: string | null) {
  let filename: string;
  try {
    filename = decodeURIComponent(header ?? "").normalize("NFC").trim();
  } catch {
    throw new DocumentError(400, "The file name is invalid.");
  }
  if (!fileFormat(filename) || filename.startsWith(".") || filename.length <= 4 || Buffer.byteLength(filename) > 240 || /[/\\\p{Cc}\p{Cf}]/u.test(filename)) {
    throw new DocumentError(400, "Choose a valid PDF, DOCX or XLSX file.");
  }
  return filename;
}

export function hasPdfSignature(bytes: Buffer) {
  return /^%PDF-(?:1\.[0-7]|2\.0)[\r\n]/.test(bytes.subarray(0, 10).toString("latin1"));
}

export function uploadedFilename(request: Request) {
  const type = request.headers.get("content-type")?.toLowerCase();
  if (!Object.values(formats).includes(type ?? "")) throw new DocumentError(415, "Unsupported document type.");
  const name = safeFilename(request.headers.get("x-document-filename"));
  if (formats[fileFormat(name)!] !== type) throw new DocumentError(415, "File type and extension differ.");
  return name;
}

export async function readDocumentBytes(request: Request | Response, extension = "pdf") {
  const declaredLength = request.headers.get("content-length");
  if (declaredLength && Number(declaredLength) > maxDocumentBytes) {
    throw new DocumentError(413, documentSizeError);
  }
  if (!request.body) throw new DocumentError(400, "Select a file to upload.");

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > maxDocumentBytes) {
        void reader.cancel().catch(() => undefined);
        throw new DocumentError(413, documentSizeError);
      }
      chunks.push(chunk.value);
    }
  } catch (error) {
    if (error instanceof DocumentError) throw error;
    throw new DocumentError(400, "The upload did not complete.");
  } finally {
    reader.releaseLock();
  }

  const bytes = Buffer.concat(chunks, size);
  if (extension !== "pdf") {
    const { validateOffice } = await import("./office");
    if (bytes.length < 22) throw new DocumentError(415, "Incomplete Office file.");
    await validateOffice(bytes, extension);
  } else if (!hasPdfSignature(bytes)) {
    throw new DocumentError(415, "The file does not have a valid PDF signature.");
  }
  return bytes;
}

export function fileDisposition(filename: string, download: boolean) {
  const safe = filename.toWellFormed().replace(/[/\\\p{Cc}\p{Cf}]/gu, "_");
  const fallback = safe.replace(/[^a-zA-Z0-9._ -]/g, "_") || "document.pdf";
  const encoded = encodeURIComponent(safe).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
  return `${download ? "attachment" : "inline"}; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

export function parseByteRange(header: string | null, size: number) {
  if (!header || !/^bytes=/i.test(header) || header.includes(",")) return null;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header.trim());
  if (!match || (!match[1] && !match[2]) || size < 1) return false;
  const first = match[1] ? Number(match[1]) : null;
  const last = match[2] ? Number(match[2]) : null;
  if ((first !== null && !Number.isSafeInteger(first)) || (last !== null && !Number.isSafeInteger(last))) return false;
  if (first === null) return last ? { start: Math.max(0, size - last), end: size - 1 } : false;
  if (first >= size || (last !== null && last < first)) return false;
  return { start: first, end: Math.min(last ?? size - 1, size - 1) };
}
