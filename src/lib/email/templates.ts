import type { MailKind } from "@prisma/client";

const messages = {
  OTP: ["Verify your email", "Enter this six-digit code in your registration window. It expires in five minutes. Never share it with anyone.", "Open portal", ""],
  SCHEME: ["Scheme status updated", "A scheme you submitted has been reviewed.", "View schemes", ""],
  TASK: ["New task assignment", "You have been assigned a task.", "View tasks", ""],
  REVIEW: ["Document review complete", "An administrator reviewed your document.", "View documents", ""],
  INVITE: ["Complete your Scheme Management System registration", "Use this link to choose your password and finish setting up your account.", "Complete registration", "24 hours"],
  WELCOME: ["Welcome to Scheme Management System", "Welcome to your workspace. Your dashboard shows the schemes and tasks assigned to you.", "Go to sign in", ""],
  VERIFY: ["Verify your email address", "Confirm your department email address to activate sign-in.", "Verify email", "24 hours"],
  RESEND: ["Your new verification link", "Use this link to confirm your department email address.", "Verify email", "24 hours"],
  RESET: ["Reset your password", "We received a request to reset your account password.", "Choose a new password", "30 minutes"],
  CHANGED: ["Your password has changed", "Your password was changed and existing sessions were revoked. If you did not make this change, contact your department administrator immediately.", "Sign in", ""],
} satisfies Record<MailKind, string[]>;

function escape(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

export function renderEmail(kind: MailKind, name: string, url: string, detail?: string | null) {
  const [subject, description, action, lifetime] = messages[kind];
  const body = description + (detail && kind !== "OTP" ? " " + detail : "");
  const note = lifetime ? `This single-use link expires in ${lifetime}. If you did not expect this message, you can ignore it.` : "";
  const greeting = "Hello " + name.replace(/[\r\n]/g, " ").slice(0, 120) + ",";
  const code = kind === "OTP" && detail && /^\d{6}$/.test(detail) ? detail : "";
  const text = ["Scheme Management System", subject, greeting, body, code, action, url, note].filter(Boolean).join("\n\n");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#eef4f1;color:#15382f;font:16px/1.55 Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:20px 10px">
<div style="max-width:540px;text-align:left;background:white;border-radius:14px;overflow:hidden">
<div style="padding:18px 24px;background:#103f32;color:white;font-weight:bold">Scheme Management System</div>
<div style="padding:24px;overflow-wrap:anywhere"><h1 style="font-size:23px;line-height:1.3;margin:0 0 20px">${subject}</h1>
<p>${escape(greeting)}</p><p>${escape(body)}</p>
${code ? '<p style="font-size:30px;font-weight:700;letter-spacing:6px;text-align:center;background:#eef7f1;padding:16px">' + code + '</p>' : ""}
<p style="margin:28px 0"><a href="${escape(url)}" style="display:inline-block;background:#087353;color:white;padding:13px 20px;border-radius:8px;text-decoration:none;font-weight:bold">${action}</a></p>
${note ? `<p style="color:#45645b;font-size:14px">${note}</p>` : ""}
<p style="font-size:13px;word-break:break-all"><a style="color:#087353" href="${escape(url)}">${escape(url)}</a></p>
</div></div></td></tr></table></body></html>`;
  return { subject, html, text };
}
