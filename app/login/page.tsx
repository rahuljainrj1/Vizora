import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Check, CircleAlert, MailCheck } from "lucide-react";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { accessCookie, requireWorkspaceMember, VendorAccessError, vendorDestination } from "@/lib/supabase/auth";
import { marketingSans } from "../marketing-font";
import { WorkspaceAuthForm } from "./workspace-auth-form";
import styles from "./login.module.css";

type AuthPageProps = {
  searchParams: Promise<{ mode?: string | string[]; notice?: string | string[]; next?: string | string[] }>;
};

export async function generateMetadata({ searchParams }: AuthPageProps): Promise<Metadata> {
  const { mode, notice } = await searchParams;
  return {
    title: notice === "confirm" ? "Check your email" : mode === "signup" ? "Create your workspace" : "Sign in",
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
    body: "Check your email and password. If you just created an account, use the same details to sign in.",
  },
  "sales-link": {
    title: "Check your work email",
    body: "If your email is linked to a showroom team, you’ll receive a sign-in link.",
  },
  "invalid-sales-email": {
    title: "Check your email address",
    body: "Enter the work email that received the showroom invitation.",
  },
  callback: {
    title: "We couldn’t verify this link",
    body: "Open the confirmation link in the browser you used to sign up. If you’ve already confirmed your email, sign in below.",
  },
};

const previewProducts = [
  { name: "Oak cabinetry", detail: "Natural oak, matte finish", image: "/showroom/oak.webp" },
  { name: "Limestone worktop", detail: "Honed limestone, 30 mm", image: "/showroom/kitchen.webp" },
  { name: "Brushed brass handles", detail: "Warm brass, 160 mm", image: "/showroom/cabinetry.webp" },
];

function ProductShowcase() {
  return (
    <aside className={styles.showcaseColumn} aria-label="About Vizora">
      <div className={styles.showcase}>
        {/* Swap src for your best hero shot if kitchen.webp is a small crop. */}
        <Image
          src="/showroom/kitchen.webp"
          alt=""
          fill
          sizes="55vw"
          className={styles.showcaseImage}
        />

        <div className={styles.showcaseCopy}>
          <h2 className={styles.showcaseTitle}>Turn showroom visits into quotes.</h2>
          <p className={styles.showcaseDescription}>
            Shortlist products with your customer, then carry their choices straight into the quote.
          </p>
        </div>

        <div className={styles.previewCard} role="group" aria-label="Example of a shared selection">
          <div className={styles.previewHeader}>
            <p className={styles.previewTitle}>Modern kitchen refresh</p>
            <span className={styles.previewCount}>3 selected</span>
          </div>
          <ul className={styles.previewProducts}>
            {previewProducts.map((product) => (
              <li className={styles.previewProduct} key={product.name}>
                <span className={styles.previewImage}>
                  <Image src={product.image} alt="" width={44} height={44} sizes="44px" unoptimized />
                </span>
                <span className={styles.previewText}>
                  <span className={styles.previewProductName}>{product.name}</span>
                  <span className={styles.previewProductDetail}>{product.detail}</span>
                </span>
                <span className={styles.selectedMark}>
                  <Check size={12} strokeWidth={3} aria-hidden="true" />
                  <span className="sr-only">Selected</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </aside>
  );
}

export default async function LoginPage({ searchParams }: AuthPageProps) {
  const { mode, notice: noticeCode, next } = await searchParams;
  const signup = mode === "signup";
  const destination = vendorDestination(next);
  if (!noticeCode && (await cookies()).get(accessCookie)?.value) {
    const signedIn = await requireWorkspaceMember().then(() => true, error => {
      if (error instanceof VendorAccessError) return false;
      throw error;
    });
    if (signedIn) redirect(destination);
  }
  const signInHref = `/login?${new URLSearchParams({ next: destination })}`;
  const signupHref = `/login?${new URLSearchParams({ mode: "signup", next: destination })}`;
  const confirmation = noticeCode === "confirm";
  const notice =
    noticeCode === "invalid"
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
    <div className={`${styles.page} ${marketingSans.className}`}>
      <a href="#auth-main" className={styles.skipLink}>
        Skip to form
      </a>

      <div className={styles.formColumn}>
        <header className={styles.header}>
          <Link href="/" aria-label="Vizora home" className={styles.wordmark}>
            <Image src="/brand/vizora-app-icon.svg" alt="" width={28} height={28} className={styles.logoMark} />
            <span>Vizora</span>
          </Link>
        </header>

        <main id="auth-main" tabIndex={-1} className={styles.authMain} aria-labelledby="auth-title">
          {confirmation ? (
            <>
              <span className={styles.confirmationIcon}>
                <MailCheck size={24} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <h1 id="auth-title" className={styles.heading}>
                Check your email
              </h1>
              <p className={styles.subtitle}>
                We sent you a confirmation link. Open it in this browser to finish setting up your workspace.
              </p>
              <div className={styles.confirmationActions}>
                <Link href={signInHref} className={styles.submit}>
                  Back to sign in
                </Link>
                <Link href={signupHref} className={styles.textLink}>
                  Use a different email
                </Link>
              </div>
            </>
          ) : (
            <>
              <h1 id="auth-title" className={styles.heading}>
                {signup ? "Create your workspace" : "Sign in"}
              </h1>
              {signup && <p className={styles.subtitle}>Free to start. No credit card needed.</p>}

              {notice && (
                <div role="alert" className={styles.notice}>
                  <CircleAlert className={styles.noticeIcon} size={16} aria-hidden="true" />
                  <div>
                    <p className={styles.noticeTitle}>{notice.title}</p>
                    <p>{notice.body}</p>
                  </div>
                </div>
              )}

              <WorkspaceAuthForm key={signup ? "signup" : "login"} signup={signup} destination={destination} />

              {!signup && <details className="mt-4 text-detail">
                <summary className="cursor-pointer font-medium">Sign in with a team email</summary>
                <form action="/auth/session" method="post" className="mt-3 grid gap-2">
                  <input type="hidden" name="intent" value="sales-link" />
                  <label htmlFor="sales-email" className={styles.label}>Invited work email</label>
                  <input id="sales-email" className={styles.input} type="email" name="email" autoComplete="email" required maxLength={254} />
                  <button className={styles.submit} type="submit">Email me a sign-in link</button>
                </form>
              </details>}

              <p className={styles.switchRow}>
                {signup ? (
                  <>
                    Already have an account? <Link href={signInHref}>Sign in</Link>
                  </>
                ) : (
                  <>
                    New to Vizora? <Link href={signupHref}>Create an account</Link>
                  </>
                )}
              </p>
            </>
          )}
        </main>
      </div>

      <ProductShowcase />
    </div>
  );
}