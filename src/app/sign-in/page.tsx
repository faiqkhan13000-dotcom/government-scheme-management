import { LockKeyhole, Mail } from "lucide-react";
import { redirect, unstable_rethrow } from "next/navigation";
import { FormField } from "@/components/form-field";
import { FieldError, ManagementForm } from "@/components/management-form";
import { Input } from "@/components/ui/input";
import { DatabaseConfigError } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";
import { signIn } from "./actions";
import { PasswordInput } from "./password-input";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in" };

export default async function SignInPage() {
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
          <p className="text-3xl font-bold tracking-tight text-[#103f32]">EPD</p>
          <p className="max-w-sm text-2xl font-semibold leading-tight tracking-tight text-white sm:text-3xl md:text-4xl">
            Government Schemes Monitoring System
          </p>
        </div>
        <section aria-labelledby="login-heading" className="mx-auto grid w-full max-w-[440px] content-center gap-7 px-6 py-8 sm:p-10">
          <header className="space-y-2">
            <h1 className="page-title" id="login-heading">Sign in</h1>
            <p className="text-sm text-muted-foreground">Use your department account to continue.</p>
          </header>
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
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <LockKeyhole size={14} aria-hidden="true" /> Access is restricted to authorized users.
          </p>
        </section>
      </div>
    </main>
  );
}
