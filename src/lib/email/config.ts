import { z } from "zod";

export const address = z.string().max(254).regex(/^[^\r\n]+$/).trim().toLowerCase().pipe(z.email());

export function appOrigin() {
  const url = new URL(z.string().url().parse(process.env.APP_URL));
  if (url.username || url.password || url.href !== url.origin + "/" ||
      (url.protocol !== "https:" && !(process.env.NODE_ENV !== "production" &&
        url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname)))) {
    throw new Error("Invalid application origin");
  }
  if (process.env.NODE_ENV === "production" &&
      /^(localhost|127\.0\.0\.1|\[::1\])$|\.(localhost|invalid|test)$/i.test(url.hostname)) {
    throw new Error("A public application origin is required");
  }
  return url.origin;
}

export function sendingConfig() {
  if (process.env.RESEND_DEBUG === "true" || process.env.RESEND_BASE_URL) {
    throw new Error("Use the default Resend endpoint with debug logging disabled.");
  }
  const key = process.env.RESEND_API_KEY;
  if (!key || !/^re_\S+$/.test(key)) throw new Error("Invalid sending key");
  const sender = z.string().max(320).regex(/^[^\r\n]+$/).parse(process.env.EMAIL_FROM);
  const match = /^([\p{L}0-9 .&_-]{1,60}) <([^<>]+)>$/u.exec(sender);
  const email = address.parse(match?.[2] ?? sender);
  if (process.env.NODE_ENV === "production" &&
      (/@resend\.dev$|\.(invalid|test|localhost)$|@example\.(com|org|net)$/i.test(email) || /^re_(local|test|example)(_|$)/i.test(key))) {
    throw new Error("A verified sender and production sending key are required");
  }
  return { key, from: (match?.[1] ?? "Scheme Management System") + " <" + email + ">", origin: appOrigin() };
}
