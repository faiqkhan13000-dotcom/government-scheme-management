"use client";

import { useEffect, useState, type FormEvent } from "react";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Flow } from "../flows";

const headings = {
  signup: ["Create your account", "Create account"],
  register: ["Complete registration", "Create password"],
  verify: ["Verify your email", "Confirm email address"],
  "forgot-password": ["Forgot password?", "Send reset link"],
  "reset-password": ["Choose a new password", "Change password"],
  "resend-verification": ["Resend verification", "Send verification link"],
};

export function AccountForm({ flow }: { flow: Flow }) {
  const [token, setToken] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [message, setMessage] = useState("");
  const signup = flow === "signup";
  const email = signup || flow === "forgot-password" || flow === "resend-verification";
  const password = signup || flow === "register" || flow === "reset-password";
  const [verification, setVerification] = useState<{email: string; challenge: string}>();
  const [heading, submit] = headings[flow];

  useEffect(() => {
    if (signup) {
      try {
        const saved = JSON.parse(sessionStorage.getItem("registration") ?? "null");
        if (saved?.email && saved?.challenge) setVerification(saved);
      } catch { /* Registration also works without browser storage. */ }
    }
  }, [signup]);

  useEffect(() => {
    if (!email && location.hash) {
      setToken(location.hash.slice(1));
      history.replaceState(history.state, "", location.pathname);
    }
  }, [email]);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
    if (verification) {
      const resend = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "resend";
      await post({ ...verification, flow: resend ? "resend-otp" : "otp", code: values.get("code") });
      return;
    }
    if (password && values.get("password") !== values.get("confirm")) {
      setMessage("Passwords must match.");
      return;
    }
    await post({ flow, token, name: values.get("name"), email: values.get("email"), password: values.get("password") });
  }

  async function post(input: Record<string, unknown>) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/account", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input), signal: AbortSignal.timeout?.(30000),
      });
      const result = await response.json();
      setMessage(result.message);
      if (!response.ok) return;
      if (input.flow === "otp") {
        try { sessionStorage.removeItem("registration"); } finally { location.replace("/dashboard"); }
      }
      else if (input.flow === "reset-password") location.replace("/sign-in?reset=1");
      else if (result.challenge) {
        const data = { email: String(input.email), challenge: result.challenge };
        setVerification(data);
        try { sessionStorage.setItem("registration", JSON.stringify(data)); } catch { /* The code remains usable in this tab. */ }
      }
      else setDone(true);
    } catch {
      setMessage("Unable to reach the service. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (verification) return (
    <form onSubmit={send} method="post" action="/api/account" className="space-y-5">
      <h1 className="page-title">Verify your email</h1>
      <p className="text-sm">Enter the six-digit code for {verification.email}. It expires in 5 minutes.</p>
      <FormField label="Verification code" required>
        <Input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" required className="h-12 text-center text-xl tracking-[.35em]" />
      </FormField>
      <Button type="submit" disabled={busy} className="w-full">{busy ? "Please wait…" : "Verify and continue"}</Button>
      <button type="button" className="mr-5 text-sm underline" disabled={busy} onClick={() => {
        try { sessionStorage.removeItem("registration"); } catch { /* Storage may be disabled. */ }
        setVerification(undefined); setMessage("");
      }}>Change details</button>
      <button type="submit" value="resend" formNoValidate disabled={busy} className="text-sm font-semibold text-primary">Resend code</button>
      <p className="text-sm text-muted-foreground">Wait 60 seconds before requesting a new code. Only the latest code works.</p>
      <p role="status" className="text-sm">{message}</p>
    </form>
  );

  return (
    <>
      <h1 className="page-title">{heading}</h1>
      {!done && <form method="post" action="/api/account" onSubmit={send} className="space-y-5">
        {signup && <>
          <FormField label="Full name" required>
            <Input name="name" autoComplete="name" maxLength={120} required />
          </FormField>
        </>}
        {email && <FormField label="Email address" required>
          <Input name="email" type="email" autoComplete="email" maxLength={254} required />
        </FormField>}
        {flow === "verify" && <p>Confirm this email address to enable sign-in for your department account.</p>}
        {password && <>
          <p className="text-sm text-muted-foreground">Use 15–256 characters with at least five different characters.</p>
          <FormField label={signup ? "Password" : "New password"} required><Input name="password" type="password" autoComplete="new-password" minLength={15} maxLength={256} required /></FormField>
          <FormField label="Confirm password" required><Input name="confirm" type="password" autoComplete="new-password" minLength={15} maxLength={256} required /></FormField>
        </>}
        <Button type="submit" className="w-full" disabled={busy || (!email && !token)}>{busy ? "Please wait…" : submit}</Button>
      </form>}
      <div role="status" className="text-sm">{message || (!email && !token ? "Open the link in your email to continue." : "")}</div>
    </>
  );
}
