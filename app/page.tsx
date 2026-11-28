import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowRight, ArrowUpRight, Plus } from "lucide-react";
import { ProductShowcase } from "@/components/marketing/product-showcase";
import { demoSelectionPath } from "@/components/marketing/sample-selection";
import { Button } from "@/components/ui/button";
import { getMarketingOrigin } from "@/lib/marketing-url";
import { marketingSans } from "./marketing-font";
import styles from "./marketing.module.css";

const title = "Showroom Sales and Product Selection Software";
const description = "Help customers compare products and shortlist finishes during their showroom appointment. Use their choices to prepare a quote, or share the selection if they need more time.";
const origin = getMarketingOrigin();
const signup = "/login?mode=signup";
const container = "mx-auto w-full max-w-[1280px] px-5 sm:px-8 lg:px-12";
const textLink = "inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-ink underline decoration-hairline-strong underline-offset-4 hover:decoration-ink";

export const metadata: Metadata = {
  title: { absolute: `${title} | Vizora` },
  description,
  alternates: origin ? { canonical: `${origin}/` } : undefined,
  openGraph: {
    title: `${title} | Vizora`,
    description,
    type: "website",
    siteName: "Vizora",
    url: origin ? `${origin}/` : undefined,
  },
  twitter: { card: "summary_large_image", title: `${title} | Vizora`, description },
};

const workflow = [
  ["Gather the options during the visit", "Pull the products you’re discussing into one selection as you work through materials and finishes together."],
  ["Compare, shortlist, and get to the quote", "Review options side by side, save the customer’s choices, and use the shortlist to prepare a quote when they’re ready."],
  ["Pick up where you left off", "If they need more time, share the selection by link or QR code. See what they save or revisit before you follow up."],
];

const audiences = [
  ["Kitchen showrooms", "Keep cabinet fronts, countertops, and hardware together after a design appointment."],
  ["Bathroom showrooms", "Bring vanities, fixtures, and finishes into one selection customers can review at home."],
  ["Custom cabinetry", "Compare door profiles, wood species, and finishes before preparing a quote."],
];

const questions = [
  ["Is Vizora a CRM?", "Vizora helps your team compare products with customers and record their choices during a showroom visit. Share the selection if they need more time. Keep contacts, pipelines, and quotes in your existing tools."],
  ["Do customers need to create an account?", "Customers open their selection in a browser and can compare products, save favorites, and add notes without creating an account."],
  ["Can customers share a selection with a partner?", "Yes. Anyone with the link can open the selection and contribute to its shared shortlist and notes."],
  ["Can I upload my existing products?", "Yes. Add products individually to your library with their SKU, name, photos, material, and finish."],
  ["How does my sales team use Vizora?", "Build a selection during the appointment, compare options with the customer, and use their shortlist to prepare a quote. If they need more time, share the same selection and check its activity before following up."],
  ["Is it suitable for small showrooms?", "Yes. Vizora is designed for independent showrooms where a small team handles appointments, product choices, and follow-up."],
  ["What happens after a customer receives their link?", "They can open it on a phone or computer, compare up to three products at a time, save favorites, and leave notes. The same link takes them back to their selection."],
];

function Wordmark() {
  return (
    <Link href="/" aria-label="Vizora home" className={`${styles.wordmark} inline-flex min-h-11 items-center leading-none text-current`}>
      Vizora
    </Link>
  );
}

function TryButton() {
  return (
    <Button asChild variant="ink" className={`${styles.primary} px-4 text-sm`}>
      <Link href={signup}>Set up your showroom <ArrowRight size={16} aria-hidden="true" /></Link>
    </Button>
  );
}

export default function HomePage() {
  return (
    <div className={`${styles.site} ${marketingSans.variable}`}>
      <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-4 focus:z-50 focus:bg-surface-soft focus:p-3">Skip to content</a>
      <header className={styles.masthead}>
        <div className={`${container} flex min-h-16 items-center justify-between gap-3 sm:min-h-[72px]`}>
          <Wordmark />
          <nav aria-label="Main navigation" className="flex items-center gap-4 text-sm font-medium text-body sm:gap-8">
            <a className="hidden min-h-11 items-center hover:text-ink sm:inline-flex" href="#how-it-works">How it works</a>
            <a className="inline-flex min-h-11 items-center hover:text-ink" href="#demo">Demo</a>
            <a className="inline-flex min-h-11 items-center hover:text-ink" href="#pricing">Pricing</a>
          </nav>
          <div className="flex items-center gap-4">
            <Link href="/login" className="inline-flex min-h-11 items-center whitespace-nowrap text-sm font-medium hover:text-[var(--accent-hover)]">Sign in</Link>
            <Button asChild variant="outline" className="hidden rounded-md border-hairline-strong px-3 md:inline-flex">
              <Link href={signup}>Get started</Link>
            </Button>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1}>
        <section className={`${container} ${styles.hero}`}>
          <div className={styles.heroCopy}>
            <p className={styles.heroLabel}>Product selection for independent showrooms</p>
            <h1 className={styles.heroTitle}>Help customers choose. Get to the quote.</h1>
            <p className={styles.heroDescription}>
              Compare finishes side by side during the appointment and save the customer’s shortlist. When they’re ready, use it to prepare the quote. If they need more time, share the same selection.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 sm:mt-8">
              <Button asChild variant="ink" className={`${styles.primary} px-4`}>
                <Link href={signup}>Set up your showroom <ArrowRight size={16} aria-hidden="true" /></Link>
              </Button>
              <a href="#demo" className={styles.heroLink}>View demo <ArrowDown size={15} aria-hidden="true" /></a>
            </div>
          </div>
          <div className={styles.heroPhoto}>
            <Image
              src="/showroom/workshop-interior.webp"
              alt="Sunlit kitchen showroom with oak cabinets and a honed limestone island"
              fill
              preload
              unoptimized
              className="object-cover"
            />
          </div>
        </section>

        <section id="demo" aria-labelledby="demo-title" className="scroll-mt-6 border-y border-hairline bg-surface-card">
          <div className={`${container} py-9 sm:py-12 lg:py-14`}>
            <div className="mb-5 grid gap-2 border-b border-hairline pb-4 sm:mb-7 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.64fr)] sm:items-end sm:gap-8">
              <h2 id="demo-title" className={styles.display}>Try a kitchen selection.</h2>
              <p className="max-w-[36ch] text-sm leading-6 text-body sm:justify-self-end">
                Compare two cabinet finishes and save the ones you’d put on a quote.
              </p>
            </div>
            <ProductShowcase />
            <p className="mt-2.5 text-sm text-body">Sample products. Changes stay in this preview.</p>
          </div>
        </section>

        <section id="how-it-works" className={`${container} grid scroll-mt-6 gap-8 border-t border-hairline py-12 sm:py-16 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] lg:gap-16`}>
          <div>
            <h2 className={`${styles.display} max-w-[15ch]`}>Make the most of the appointment.</h2>
            <p className="mt-4 max-w-[43ch] leading-7 text-body">
              Keep photos, finishes, and materials together so customers can narrow their options while you’re there to answer questions.
            </p>
          </div>
          <ol className="divide-y divide-hairline border-y border-hairline">
            {workflow.map(([name, body], index) => (
              <li key={name} className="grid grid-cols-[2rem_1fr] gap-3 py-4 sm:grid-cols-[3rem_1fr] sm:py-5">
                <span aria-hidden="true" className="pt-0.5 text-sm font-medium tabular-nums text-body">{String(index + 1).padStart(2, "0")}</span>
                <div>
                  <h3 className="font-semibold tracking-tight sm:text-lg">{name}</h3>
                  <p className="mt-1 max-w-[55ch] leading-7 text-body">{body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section id="built-for" className={`${styles.industry} scroll-mt-6`}>
          <div className={`${container} grid gap-6 py-9 sm:gap-8 sm:py-12 lg:grid-cols-[minmax(0,1.14fr)_minmax(0,0.86fr)] lg:items-center lg:gap-14`}>
            <div className="relative aspect-[5/4] overflow-hidden bg-surface-elevated sm:aspect-[3/2]">
              <Image
                src="/showroom/bathroom.webp"
                alt="A timber vanity and warm stone finishes in a bathroom showroom"
                fill
                unoptimized
                className="object-cover"
              />
            </div>
            <div>
              <h2 className={styles.display}>For kitchen, bath, and cabinetry showrooms.</h2>
              <dl className="mt-4 divide-y divide-hairline">
                {audiences.map(([name, detail]) => (
                  <div key={name} className="py-3">
                    <dt className="font-semibold">{name}</dt>
                    <dd className="mt-1 max-w-[40ch] text-sm leading-6 text-body">{detail}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-2 text-sm leading-6 text-body">Tile and flooring showrooms can use the same workflow for colors, patterns, and finishes.</p>
            </div>
          </div>
        </section>

        <section id="pricing" className={`${container} grid scroll-mt-6 gap-7 py-14 sm:py-20 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] lg:gap-16`}>
          <div>
            <h2 className={styles.display}>Showroom pricing</h2>
            <p className="mt-4 max-w-[42ch] leading-7 text-body">Set up a showroom account and build a selection with your own products. You can also open the sample to see what your customers will receive.</p>
            <Link href={demoSelectionPath} className={`${textLink} mt-2`}>Open sample selection <ArrowUpRight size={15} aria-hidden="true" /></Link>
          </div>
          <div className="border-y border-hairline-strong py-5 sm:py-6">
            <p className="text-sm font-semibold text-body">Planned subscription</p>
            <p className="mt-2 flex flex-wrap items-baseline gap-3 text-sm text-body">
              <strong className="text-5xl font-semibold tracking-tight text-ink">$99</strong> USD per showroom / month
            </p>
            <p className="mt-3 max-w-[54ch] leading-7 text-body">Product library, customer links, side-by-side comparison, shared shortlists and notes, and selection activity.</p>
            <p className="mt-2 text-sm leading-6 text-body">You can create an account now without payment.</p>
            <div className="mt-5"><TryButton /></div>
          </div>
        </section>

        <section id="faq" className={`${container} scroll-mt-6`}>
          <div className="grid gap-7 border-t border-hairline pt-9 pb-12 sm:pt-12 sm:pb-16 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] lg:gap-16">
            <h2 className={styles.display}>Frequently asked questions</h2>
            <div className="divide-y divide-hairline border-y border-hairline">
              {questions.map(([question, answer]) => (
                <details key={question} className="group">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 py-3 font-medium [&::-webkit-details-marker]:hidden">
                    {question}
                    <Plus size={17} className="shrink-0 group-open:rotate-45" aria-hidden="true" />
                  </summary>
                  <p className="max-w-[60ch] pb-4 leading-7 text-body">{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="border-y border-hairline bg-surface-card">
          <div className={`${container} flex flex-wrap items-center justify-between gap-5 py-8 sm:py-11`}>
            <h2 className={`${styles.display} max-w-[24ch]`}>Build a selection for your next appointment.</h2>
            <TryButton />
          </div>
        </section>
      </main>

      <footer className={`${container} flex flex-wrap items-center justify-between gap-4 py-5`}>
        <Wordmark />
        <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-body">
          <a href="#how-it-works" className="hover:underline">Workflow</a>
          <a href="#built-for" className="hover:underline">Showrooms</a>
          <a href="#pricing" className="hover:underline">Pricing</a>
          <a href="#faq" className="hover:underline">FAQ</a>
        </nav>
      </footer>
    </div>
  );
}
