import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AccountForm } from "./account-form";
import { flows, type Flow } from "../flows";

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function AccountPage({ params }: { params: Promise<{ flow: string }> }) {
  const { flow } = await params;
  if (!flows.includes(flow as Flow)) notFound();
  return (
    <main className="grid min-h-dvh place-items-center bg-[#eef4f1] px-4 py-8">
      <section className="panel w-full max-w-md space-y-6 p-6 sm:p-9">
        <p className="font-semibold text-primary">Scheme Management System</p>
        <AccountForm flow={flow as Flow} key={flow} />
        <nav className="flex flex-wrap justify-between gap-3 text-sm text-primary">
          <Link href="/sign-in" className="hover:underline">Sign in</Link>
          {flow === "register" && <Link href="/account/signup" className="hover:underline">Sign up with a code</Link>}
          {flow === "verify" && <Link href="/account/resend-verification" className="hover:underline">Resend verification</Link>}
          {flow === "reset-password" && <Link href="/account/forgot-password" className="hover:underline">Request another link</Link>}
        </nav>
      </section>
    </main>
  );
}
