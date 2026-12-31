import { DocumentError, readDocumentBytes } from "@/lib/document-http";
import { maxDocumentBytes, documentSizeError } from "@/lib/document-categories";
import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { mkdir, open, realpath, stat, unlink } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";

function contains(parent: string, location: string) {
  const path = relative(parent, location);
  return !isAbsolute(path) && path !== ".." && !path.startsWith(`..${sep}`);
}

async function privateRoot(create: boolean) {
  const project = await realpath(process.cwd());
  const directory = resolve(project, process.env.DOCUMENT_STORAGE_DIR || "storage/documents");
  const publicRoots = [resolve(project, "public"), resolve(project, ".next")];
  const served = [...publicRoots, ...await Promise.all(publicRoots.map((dir) => realpath(dir).catch(() => dir)))];
  const assertPrivate = (path: string) => {
    if (contains(path, project) || served.some((root) => contains(root, path) || contains(path, root))) {
      throw new Error("Document storage must be outside all publicly served directories.");
    }
  };
  assertPrivate(directory);
  if (create) await mkdir(directory, { recursive: true, mode: 0o700 });
  const root = await realpath(directory);
  assertPrivate(root);
  const info = await stat(root);
  if (!info.isDirectory() || (info.mode & 0o077) !== 0) throw new Error("Document storage requires a private service-owned directory.");
  return root;
}

function storageConfig() {
  const origin = process.env.SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  const bucket = process.env.SUPABASE_STORAGE_BUCKET;
  if (!origin && !secret && !bucket && !process.env.VERCEL) return null;
  if (!origin || !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(origin) ||
      !secret?.startsWith("sb_secret_") || !bucket || !/^[a-zA-Z0-9_-]+$/.test(bucket)) {
    throw new Error("Configure private Supabase Storage for scheme documents.");
  }
  return { base: new URL("/storage/v1/object/", origin).href, bucket, secret };
}

function storageRequest(config: StorageConfig, key: string, method: string, bytes?: Buffer, mime = "application/pdf") {
  const path = method === "GET" ? "authenticated/" : "";
  return fetch(config.base + path + config.bucket + "/" + key, {
    method,
    headers: { apikey: config.secret, "Content-Type": mime },
    body: bytes && new Uint8Array(bytes),
    cache: "no-store",
    redirect: "error",
  });
}

type StorageConfig = NonNullable<ReturnType<typeof storageConfig>>;

async function requirePrivateBucket(config: StorageConfig) {
  const bucket = await fetch(new URL("/storage/v1/bucket/" + config.bucket, config.base), {
    headers: { apikey: config.secret },
    cache: "no-store",
    redirect: "error",
  });
  const settings = bucket.ok ? await bucket.json() : null;
  if (settings?.public !== false) throw new Error("Scheme documents require a private bucket.");
  return settings;
}

// Large files travel directly to a temporary private object. Only validated
// bytes are copied to a permanent key, which the browser cannot write to.
export async function prepareDocumentUpload(userId: string, schemeId: string, size: number) {
  if (size > maxDocumentBytes) throw new DocumentError(413, documentSizeError);
  if (!Number.isSafeInteger(size) || size < 1) throw new DocumentError(400, "Invalid file size.");
  const config = storageConfig();
  if (!config) return { direct: false };

  const bucket = await requirePrivateBucket(config);
  if (Number(bucket.file_size_limit) !== maxDocumentBytes) {
    throw new DocumentError(503, "Set the private document bucket file limit to 20 MB.");
  }
  const uploadId = randomUUID();
  const key = stagingKey(userId, schemeId, uploadId);
  const response = await fetch(config.base + "upload/sign/" + config.bucket + "/" + key, {
    method: "POST",
    headers: { apikey: config.secret, "Content-Type": "application/json" },
    body: "{}",
    cache: "no-store",
    redirect: "error",
  });
  if (!response.ok) throw new DocumentError(502, "Could not prepare the Document upload.");
  const { token } = await response.json();
  if (typeof token !== "string" || !token) throw new Error("Missing signed upload token.");
  const url = new URL(config.base + "upload/sign/" + config.bucket + "/" + key);
  url.searchParams.set("token", token);
  return { direct: true, uploadId, url: url.href };
}

function stagingKey(userId: string, schemeId: string, uploadId: string) {
  if (!/^[0-9a-f-]{36}$/.test(uploadId)) throw new DocumentError(400, "Invalid upload ID.");
  return `pending/${encodeURIComponent(userId)}/${encodeURIComponent(schemeId)}/${uploadId}.pdf`;
}

export async function readStagedDocument(userId: string, schemeId: string, uploadId: string, extension: string) {
  const config = storageConfig();
  if (!config) throw new DocumentError(400, "Direct uploads require Supabase Storage.");
  const key = stagingKey(userId, schemeId, uploadId);
  const response = await storageRequest(config, key, "GET");
  if (!response.ok) throw new DocumentError(400, "Document upload missing or expired. Select the file again.");
  try {
    return await readDocumentBytes(response, extension);
  } finally {
    const removed = await storageRequest(config, key, "DELETE").catch(() => null);
    if (!removed?.ok) console.error("Temporary PDF cleanup failed.");
  }
}

export async function storeDocument(bytes: Buffer, extension: string, mime: string) {
  const config = storageConfig();
  const key = `${randomUUID()}.${extension}`;
  if (config) {
    await requirePrivateBucket(config);
    const response = await storageRequest(config, key, "POST", bytes, mime);
    if (!response.ok) throw new Error("Private Document upload failed.");
    return {
      key,
      async discard() {
        const result = await storageRequest(config, key, "DELETE");
        if (!result.ok) throw new Error("Private file cleanup failed.");
      },
    };
  }
  const root = await privateRoot(true);
  const path = resolve(root, key);
  const handle = await open(path, "wx", 0o600);
  try {
    try {
      await handle.writeFile(bytes);
      await handle.sync();
    } finally {
      await handle.close();
    }
  } catch (error) {
    await unlink(path).catch(() => undefined);
    throw error;
  }
  return { key, discard: () => unlink(path) };
}

export async function openStoredDocument(key: string) {
  // Existing flat storage keys are also accepted. New uploads always use UUIDs.
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,254}$/.test(key)) return null;

  const config = storageConfig();
  if (config) {
    const response = await storageRequest(config, key, "GET");
    if (response.status === 404) return null;
    if (!response.ok) throw new Error("Private Document download failed.");
    return new Uint8Array(await response.arrayBuffer());
  }

  try {
    return await open(resolve(await privateRoot(false), key), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "ELOOP") return null;
    throw error;
  }
}
