export const flows = ["signup", "register", "verify", "forgot-password", "reset-password", "resend-verification"] as const;
export type Flow = typeof flows[number];
