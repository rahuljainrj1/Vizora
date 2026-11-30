import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  CircleAlert,
  Layers3,
  LockKeyhole,
  MailCheck,
  ShieldCheck,
} from "lucide-react";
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
    body: "Check your email and password. If you just created an account, use the same details to sign in.",
  },
  callback: {
    title: "We couldn’t verify this link",
    body: "Open the confirmation link in the browser you used to sign up. If you’ve already confirmed your email, sign in below.",
  },
};

const previewProducts = [
  { name: "Oak cabinetry", detail: "Natural oak · Matte finish", image: "/showroom/oak.webp" },
  { name: "Limestone worktop", detail: "Honed limestone · 30 mm", image: "/showroom/kitchen.webp" },
  { name: "Brushed brass handles", detail: "Warm brass · 160 mm", image: "/showroom/cabinetry.webp" },
];

function ModeTabs({ signup, signInHref, signupHref }: { signup: boolean; signInHref: string; signupHref: string }) {
  return (
    <nav className={styles.tabs} aria-label="Account access">
      <Link
        href={signInHref}
        className={`${styles.tab} ${signup ? "" : styles.tabActive}`}
        aria-current={signup ? undefined : "page"}
      >
        Sign in
      </Link>
      <Link
        href={signupHref}
        className={`${styles.tab} ${signup ? styles.tabActive : ""}`}
        aria-current={signup ? "page" : undefined}
      >
        Create account
      </Link>
    </nav>
  );
}

function ProductPreview() {
  return (
    <div className={styles.previewCard} role="group" aria-label="Example of a shared product selection">
      <div className={styles.previewHeader}>
        <div>
          <span className={styles.previewEyebrow}>Shared selection</span>
          <p className={styles.previewTitle}>Modern kitchen refresh</p>
        </div>
        <span className={styles.previewCount}>3 options</span>
      </div>
      <div className={styles.previewProducts}>
        {previewProducts.map((product) => (
          <div className={styles.previewProduct} key={product.name}>
            <div className={styles.previewImage}>
              <Image
                src={product.image}
                alt=""
                width={44}
                height={44}
                sizes="44px"
                unoptimized
              />
            </div>
            <div className="min-w-0">
              <p className={styles.previewProductName}>{product.name}</p>
              <span className={styles.previewProductDetail}>{product.detail}</span>
            </div>
            <span className={styles.selectedMark} aria-label="Selected">
              <Check size={13} strokeWidth={2.5} aria-hidden="true" />
            </span>
          </div>
        ))}
      </div>
      <div className={styles.previewFooter}>
        <CheckCircle2 size={14} aria-hidden="true" />
        <span>Choices confirmed and ready to quote</span>
        <ArrowUpRight className={styles.previewArrow} size={14} aria-hidden="true" />
      </div>
    </div>
  );
}

function ProductShowcase() {
  return (
    <aside className={styles.showcaseColumn} aria-label="Vizora product overview">
      <div className={styles.showcase}>
        <div className={styles.showcaseMedia} role="img" aria-label="Sunlit kitchen showroom with oak cabinets and a limestone island" />
        <div className={styles.showcaseOverlay} aria-hidden="true" />

        <div className={styles.showcaseTop}>
          <span className={styles.showcaseBrand}>
            <Layers3 size={15} aria-hidden="true" />
            Vizora workspace
          </span>
          <span className={styles.showcaseBadge}>
            <span className={styles.liveDot} aria-hidden="true" />
            Built for showrooms
          </span>
        </div>

        <div className={styles.showcaseContent}>
          <div>
            <p className={styles.showcaseEyebrow}>FROM SHOWROOM VISIT TO SHORTLIST</p>
            <h2 className={styles.showcaseTitle}>
              A clearer path to the <span className={styles.showcaseAccent}>quote.</span>
            </h2>
            <p className={styles.showcaseDescription}>
              Compare products side by side, capture what your customer loves, and carry every detail into your next quote.
            </p>
            <ul className={styles.featureList}>
              <li><Check size={12} aria-hidden="true" /> Side-by-side comparison</li>
              <li><Check size={12} aria-hidden="true" /> Shareable shortlists</li>
              <li><Check size={12} aria-hidden="true" /> Customer notes</li>
            </ul>
          </div>
          <ProductPreview />
        </div>

        <div className={styles.showcaseFooter}>
          <span>Kitchens · Bathrooms · Cabinetry · Tile &amp; flooring</span>
          <span className={styles.showcaseFooterNote}>
            <ShieldCheck size={13} aria-hidden="true" />
            No customer account needed
          </span>
        </div>
      </div>
    </aside>
  );
}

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
    <div className={`${styles.page} ${marketingStyles.site} ${marketingSans.variable}`}>
      <a
        href="#auth-main"
        className={`sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-surface-soft focus:px-4 focus:py-3 focus:text-sm focus:font-semibold focus:text-ink ${styles.skipLink}`}
      >
        Skip to authentication
      </a>

      <div className={styles.formColumn}>
        <header className={styles.header}>
          <Link href="/" aria-label="Vizora home" className={styles.wordmark}>
            <Image src="/brand/vizora-app-icon.svg" alt="" width={30} height={30} className={styles.logoMark} />
            <span>Vizora</span>
          </Link>
          <Link href="/demo/selection" className={styles.demoLink}>
            <span className="hidden sm:inline">Explore interactive demo</span>
            <span className="sm:hidden">Demo</span>
            <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </header>

        <main id="auth-main" tabIndex={-1} className={`${styles.authMain} focus:outline-none`} aria-labelledby="auth-title">
          <section className={styles.authCard}>
            {confirmation ? (
              <div>
                <div className={styles.confirmationIcon}>
                  <MailCheck size={27} strokeWidth={1.8} aria-hidden="true" />
                </div>
                <p className={`${styles.eyebrow} mt-6`}>One last step</p>
                <h1 id="auth-title" className={styles.confirmationTitle}>Check your inbox</h1>
                <p className={styles.confirmationBody}>
                  We sent a confirmation link to your email. Open it in this browser to finish setting up your showroom workspace.
                </p>

                <ol className={styles.confirmationSteps} aria-label="Account setup progress">
                  <li className={`${styles.confirmationStep} ${styles.confirmationStepDone}`}>
                    <strong><Check size={13} aria-hidden="true" /></strong>
                    <span>Account details submitted</span>
                  </li>
                  <li className={`${styles.confirmationStep} ${styles.confirmationStepActive}`} aria-current="step">
                    <strong>2</strong>
                    <span>Confirm your email address</span>
                  </li>
                  <li className={styles.confirmationStep}>
                    <strong>3</strong>
                    <span>Start building your first selection</span>
                  </li>
                </ol>

                <div className={styles.confirmationActions}>
                  <Button asChild variant="default" className={styles.submit}>
                    <Link href={signInHref}>
                      Back to sign in
                      <ArrowRight className={styles.submitIcon} size={17} aria-hidden="true" />
                    </Link>
                  </Button>
                  {signup && (
                    <Link href={signupHref} className={styles.textLink}>Use a different email address</Link>
                  )}
                </div>

                <p className={styles.assurance}>
                  <LockKeyhole className={styles.assuranceIcon} size={14} aria-hidden="true" />
                  Open the link in the same browser you used to sign up.
                </p>
              </div>
            ) : (
              <div>
                <div>
                  <p className={styles.eyebrow}>
                    <span className={styles.eyebrowDot} aria-hidden="true" />
                    Showroom workspace
                  </p>
                  <ModeTabs signup={signup} signInHref={signInHref} signupHref={signupHref} />
                  <h1 id="auth-title" className={styles.heading}>
                    {signup ? "Create your workspace" : "Welcome back to Vizora"}
                  </h1>
                  <p className={styles.subtitle}>
                    {signup
                      ? "Bring your products, customer choices, and quote-ready details into one place."
                      : "Sign in to manage products, customer selections, and showroom follow-up."}
                  </p>
                </div>

                {notice && (
                  <div role="alert" className={styles.notice}>
                    <CircleAlert className={styles.noticeIcon} size={18} aria-hidden="true" />
                    <div>
                      <p>{notice.title}</p>
                      <p>{notice.body}</p>
                    </div>
                  </div>
                )}

                <WorkspaceAuthForm key={signup ? "signup" : "login"} signup={signup} destination={destination} />
              </div>
            )}
          </section>

          <p className={styles.assurance}>
            {signup ? (
              <CheckCircle2 className={styles.assuranceIcon} size={14} aria-hidden="true" />
            ) : (
              <LockKeyhole className={styles.assuranceIcon} size={14} aria-hidden="true" />
            )}
            {signup
              ? "No credit card required. Free to get started."
              : "Private workspace. Share only the selections you choose."}
          </p>
        </main>
      </div>

      <ProductShowcase />
    </div>
  );
}
