import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, CircleAlert, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { vendorDestination } from "@/lib/supabase/auth";
import { marketingSans } from "../marketing-font";
import marketingStyles from "../marketing.module.css";
import { WorkspaceAuthForm } from "./workspace-auth-form";
import styles from "./login.module.css";

type AuthPageProps = {
  searchParams: Promise<{ mode?: string | string[]; notice?: string | string[]; next?: string | string[] }>;
};

export async function generateMetadata({ searchParams }: AuthPageProps): Promise<Metadata> {
  const { mode, notice } = await searchParams;
  return {
    title: notice === "confirm" ? "Check your email" : mode === "signup" ? "Set up your showroom" : "Sign in",
    robots: { index: false, follow: false },
  };
}

const notices = {
  "signup-failed": {
    title: "We couldn’t create your account",
    body: "Check your details and try again. If you already have a Vizora account, sign in instead.",
  },
  "login-failed": {
    title: "We couldn’t sign you in",
    body: "Check your email and password. If you just created an account, confirm your email first.",
  },
  callback: {
    title: "We couldn’t verify this link",
    body: "Open the confirmation link in the browser you used to sign up. If you’ve already confirmed your email, sign in below.",
  },
};

const linkClass = "inline-flex min-h-11 items-center rounded-sm text-sm font-semibold text-[var(--accent-hover)] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--accent-hover)]";

export default async function LoginPage({ searchParams }: AuthPageProps) {
  const { mode, notice: noticeCode, next } = await searchParams;
  const signup = mode === "signup";
  const destination = vendorDestination(next);
  const signInHref = `/login?${new URLSearchParams({ next: destination })}`;
  const signupHref = `/login?${new URLSearchParams({ mode: "signup", next: destination })}`;
  const confirmation = noticeCode === "confirm";
  const notice = noticeCode === "invalid"
    ? {
        title: "Check your details",
        body: signup
          ? "Enter your showroom name, a valid email address, and a password with at least 8 characters."
          : "Enter a valid email address and your password.",
      }
    : typeof noticeCode === "string" && Object.hasOwn(notices, noticeCode)
      ? notices[noticeCode as keyof typeof notices]
      : null;

  return (
    <div className={`${marketingStyles.site} ${marketingSans.variable} min-h-svh lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,0.98fr)]`}>
      <div className="flex min-h-svh min-w-0 flex-col">
        <header className="mx-auto flex w-full max-w-2xl items-center justify-between gap-3 px-5 pt-4 sm:px-8 sm:pt-6 lg:px-10">
          <Link
            href="/"
            aria-label="Vizora home"
            className={`${marketingStyles.wordmark} inline-flex min-h-11 items-center rounded-sm leading-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--accent-hover)]`}
          >
            Vizora
          </Link>
          <Link href="/demo/selection" className={`${linkClass} gap-1.5 text-body`}>
            View demo <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </header>

        <main className="mx-auto flex w-full max-w-[30rem] flex-1 items-start px-5 pt-10 pb-12 sm:items-center sm:px-8 sm:pb-16" aria-labelledby="auth-title">
          {confirmation ? (
            <div className="w-full">
              <div className="mb-5 grid size-12 place-items-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-hover)]">
                <MailCheck size={24} aria-hidden="true" />
              </div>
              <h1 id="auth-title" className={styles.heading}>Check your email</h1>
              <p className="mt-3 text-base leading-7 text-body">
                Open your confirmation link in this browser to finish setting up your showroom. Once your email is confirmed, you can sign in.
              </p>
              <Button asChild variant="ink" className={`${marketingStyles.primary} mt-6 h-12 w-full rounded-lg text-sm font-semibold`}>
                <Link href={signInHref}>Back to sign in <ArrowRight size={17} aria-hidden="true" /></Link>
              </Button>
              {signup && (
                <div className="mt-3 text-center">
                  <Link href={signupHref} className={linkClass}>Use a different email address</Link>
                </div>
              )}
            </div>
          ) : (
            <div className="w-full">
              <h1 id="auth-title" className={styles.heading}>{signup ? "Set up your showroom" : "Sign in to Vizora"}</h1>
              <p className="mt-3 text-base leading-7 text-body">
                {signup ? "Create a workspace for your showroom. No payment required." : "Open your workspace to manage products and customer selections."}
              </p>

              {notice && (
                <div role="alert" className="mt-6 flex gap-3 rounded-lg border border-rose-200 bg-rose-50 p-3.5 text-sm leading-5 text-rose-950">
                  <CircleAlert size={19} className="mt-0.5 shrink-0 text-rose-700" aria-hidden="true" />
                  <div>
                    <p className="font-semibold">{notice.title}</p>
                    <p className="mt-1">{notice.body}</p>
                  </div>
                </div>
              )}

              <WorkspaceAuthForm key={signup ? "signup" : "login"} signup={signup} destination={destination} />

              <div className="mt-6 flex flex-wrap items-center justify-center gap-x-2 border-t border-hairline pt-3 text-sm text-body">
                <span>{signup ? "Already have an account?" : "New to Vizora?"}</span>
                <Link href={signup ? signInHref : signupHref} className={linkClass}>
                  {signup ? "Sign in" : "Create an account"}
                </Link>
              </div>
            </div>
          )}
        </main>
      </div>

      <aside className="hidden min-w-0 p-5 pl-0 lg:flex lg:flex-col xl:p-6 xl:pl-0">
        <div className="flex min-h-[34rem] flex-1 flex-col overflow-hidden rounded-2xl bg-ink text-on-primary">
          <div className={`${styles.showroomPhoto} min-h-80 flex-1`} aria-hidden="true" />
          <div className="px-8 py-7 xl:px-10 xl:py-9">
            <p className="max-w-[22ch] text-3xl leading-tight font-semibold tracking-tight text-balance">From showroom visit to quote</p>
            <p className="mt-2 max-w-[42ch] text-sm leading-6 text-on-primary/75">Keep agreed finishes, SKUs, and customer notes together for your next quote.</p>
          </div>
        </div>
      </aside>
    </div>
  );
}
