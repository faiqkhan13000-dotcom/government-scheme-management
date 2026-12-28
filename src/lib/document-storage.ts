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

function storageRequest(config: NonNullable<ReturnType<typeof storageConfig>>, key: string, method: string, bytes?: Buffer) {
  const path = method === "GET" ? "authenticated/" : "";
  return fetch(config.base + path + config.bucket + "/" + key, {
    method,
    headers: { apikey: config.secret, "Content-Type": "application/pdf" },
    body: bytes && new Uint8Array(bytes),
    cache: "no-store",
    redirect: "error",
  });
}

export async function storePdf(bytes: Buffer) {
  const config = storageConfig();
  const key = `${randomUUID()}.pdf`;
  if (config) {
    const bucket = await fetch(new URL("/storage/v1/bucket/" + config.bucket, config.base), {
      headers: { apikey: config.secret },
      cache: "no-store",
      redirect: "error",
    });
    if (!bucket.ok || (await bucket.json()).public !== false) {
      throw new Error("Scheme documents require a private bucket.");
    }
    const response = await storageRequest(config, key, "POST", bytes);
    if (!response.ok) throw new Error("Private PDF upload failed.");
    return {
      key,
      async discard() {
        const result = await storageRequest(config, key, "DELETE");
        if (!result.ok) throw new Error("Private PDF cleanup failed.");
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

export async function openStoredPdf(key: string) {
  // Existing flat storage keys are also accepted. New uploads always use UUIDs.
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,254}$/.test(key)) return null;

  const config = storageConfig();
  if (config) {
    const response = await storageRequest(config, key, "GET");
    if (response.status === 404) return null;
    if (!response.ok) throw new Error("Private PDF download failed.");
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
