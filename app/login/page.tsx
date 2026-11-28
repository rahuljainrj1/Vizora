import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { vendorDestination } from "@/lib/supabase/auth";
import { marketingSans } from "../marketing-font";
import styles from "../marketing.module.css";

export const metadata: Metadata = {
  title: "Showroom workspace",
  robots: { index: false, follow: false },
};

const notices: Record<string, string> = {
  invalid: "Check your details and use at least eight characters for a new password.",
  "signup-failed": "We couldn't create the account. Check your details or try signing in.",
  "login-failed": "Couldn't sign in. Check your email and password and confirm your email address.",
  confirm: "Check your email for a confirmation link. Open it in this browser, or sign in after confirming.",
  callback: "If your email is confirmed, sign in with your password to continue.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; notice?: string; next?: string }>;
}) {
  const params = await searchParams;
  const signup = params.mode === "signup";
  const destination = vendorDestination(params.next);
  const next = encodeURIComponent(destination);
  const notice = params.notice && Object.hasOwn(notices, params.notice) ? notices[params.notice] : null;

  return (
    <main className={`${styles.site} ${marketingSans.variable} min-h-screen`}>
      <header className="border-b border-hairline">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3 sm:px-8">
          <Link href="/" aria-label="Vizora home" className={`${styles.wordmark} inline-flex min-h-11 items-center leading-none`}>Vizora</Link>
          <Link href="/demo/selection" className="inline-flex min-h-11 items-center text-sm font-medium hover:underline">Open sample selection</Link>
        </div>
      </header>
      <div className="mx-auto grid max-w-6xl gap-5 px-5 py-8 sm:px-8 sm:py-12 md:grid-cols-[minmax(0,0.93fr)_minmax(0,1.07fr)] md:items-start md:gap-12 lg:gap-20">
        <div className="pt-1 sm:pt-4">
          <h1 className={styles.display}>{signup ? "Create a showroom account" : "Sign in to Vizora"}</h1>
          {signup && (
            <p className="mt-3 max-w-[36ch] leading-7 text-body">
              Add the products you sell, put together your first selection, and share it with a customer. No payment required to create an account.
            </p>
          )}
        </div>

        <div className="border border-hairline-strong bg-surface-soft p-4 sm:p-7">
          {notice ? <p role="status" className="mb-4 border-l-2 border-[var(--accent)] bg-surface-card px-3 py-2 text-sm leading-6 text-body">{notice}</p> : null}
          <form method="post" action="/auth/session" className="grid gap-4">
            <input type="hidden" name="intent" value={signup ? "signup" : "login"} />
            <input type="hidden" name="next" value={destination} />
            {signup && (
              <label className="grid gap-1.5 text-sm font-semibold">
                Showroom name
                <Input name="businessName" autoComplete="organization" maxLength={120} required />
              </label>
            )}
            <label className="grid gap-1.5 text-sm font-semibold">
              Email
              <Input name="email" type="email" autoComplete="email" maxLength={254} required />
            </label>
            <div className="grid gap-1.5 text-sm">
              <label htmlFor="workspace-password" className="font-semibold">Password</label>
              <Input id="workspace-password" name="password" type="password" autoComplete={signup ? "new-password" : "current-password"} minLength={signup ? 8 : undefined} maxLength={256} aria-describedby={signup ? "password-hint" : undefined} required />
              {signup && <p id="password-hint" className="text-body">Use at least eight characters.</p>}
            </div>
            <Button variant="ink" className={`${styles.primary} mt-1`} type="submit">{signup ? "Create account" : "Sign in"}</Button>
          </form>
          <Link className="mt-4 inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4" href={signup ? `/login?next=${next}` : `/login?mode=signup&next=${next}`}>
            {signup ? "Already have an account? Sign in" : "Create a showroom account"}
          </Link>
        </div>
      </div>
    </main>
  );
}
