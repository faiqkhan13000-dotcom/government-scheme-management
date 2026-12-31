import Link from "next/link";
import { Mail } from "lucide-react";
import { redirect, unstable_rethrow } from "next/navigation";
import { FormField } from "@/components/form-field";
import { FieldError, ManagementForm } from "@/components/management-form";
import { Input } from "@/components/ui/input";
import { DatabaseConfigError } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";
import { signIn } from "./actions";
import { PasswordInput } from "./password-input";

export const dynamic = "force-dynamic";

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ reset?: string }> }) {
  const reset = (await searchParams).reset === "1";
  let user = null;
  try {
    user = await getCurrentUser();
  } catch (error) {
    unstable_rethrow(error);
    console.error(
      error instanceof DatabaseConfigError
        ? error.message
        : "Unable to verify session due to a database error."
    );
  }
  if (user) redirect("/");

  return (
    <main className="grid min-h-dvh place-items-center bg-[#eef4f1] px-4 py-7 sm:px-7">
      <div className="grid w-full max-w-[980px] overflow-hidden rounded-2xl border bg-white shadow-[0_14px_54px_#133c3012] md:min-h-[550px] md:grid-cols-2">
        <div className="login-scene flex flex-col justify-between gap-8 p-6 sm:p-10 md:p-11">
          <p className="text-3xl font-bold tracking-tight text-[#103f32]">SMS</p>
          <p className="max-w-sm text-2xl font-semibold leading-tight tracking-tight text-white sm:text-3xl md:text-4xl">
            Scheme Management System
          </p>
        </div>
        <section aria-labelledby="login-heading" className="mx-auto grid w-full max-w-[440px] content-center gap-7 px-6 py-8 sm:p-10">
          <header className="space-y-2">
            <h1 className="page-title" id="login-heading">Sign in</h1>
            <p className="text-sm text-muted-foreground">Use your verified account to continue.</p>
          </header>
          {reset && <p role="status" className="rounded-lg bg-accent p-3 text-sm">Password changed. Sign in with your new password.</p>}
          <ManagementForm action={signIn} submit="Sign in" login>
            <FormField label="Email address" required>
              <span className="relative block">
                <Mail size={17} className="pointer-events-none absolute top-3.5 left-3 text-muted-foreground" aria-hidden="true" />
                <Input className="h-11 pl-10" type="email" name="email" autoComplete="username" required />
              </span>
            </FormField>
            <FieldError name="email" />
            <PasswordInput />
          </ManagementForm>
          <nav aria-label="Account help" className="flex flex-wrap justify-between gap-3 text-sm font-medium text-primary">
            <Link className="hover:underline" href="/account/forgot-password">Forgot password?</Link>
            <Link className="hover:underline" href="/account/resend-verification">Resend verification</Link>
          </nav>
          <p className="border-t pt-5 text-center text-sm text-muted-foreground">
            New to the portal?{" "}
            <Link href="/account/signup" className="font-semibold text-primary underline underline-offset-4">Sign up</Link>
          </p>
        </section>
      </div>
    </main>
  );
}
