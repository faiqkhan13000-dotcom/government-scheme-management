import { createHash } from "node:crypto";
import bcrypt from "bcrypt";

// Mark prehashed passwords so existing bcrypt hashes remain usable.
const prefix = "sha384:";

function prehash(password: string) {
  return createHash("sha384").update(password).digest("base64");
}

export async function hashPassword(password: string) {
  if (!password) throw new Error("Enter a password.");
  if (Buffer.byteLength(password, "utf8") > 72) {
    return prefix + await bcrypt.hash(prehash(password), 12);
  }
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string) {
  if (hash.startsWith(prefix)) {
    return bcrypt.compare(prehash(password), hash.slice(prefix.length));
  }
  const matches = await bcrypt.compare(password, hash);
  return matches && Buffer.byteLength(password, "utf8") <= 72;
}
