import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowRight, ArrowUp, Check, Plus } from "lucide-react";
import { ProductShowcase } from "@/components/marketing/product-showcase";
import { Button } from "@/components/ui/button";
import { getMarketingOrigin } from "@/lib/marketing-url";
import { marketingSans } from "./marketing-font";
import styles from "./marketing.module.css";

const title = "Showroom Sales and Product Selection Software";
const description = "Compare finishes with customers during the showroom visit and take their choices into your quoting tool. Share the selection when a decision needs to wait.";
const origin = getMarketingOrigin();
const signup = "/login?mode=signup";
const container = "mx-auto w-full max-w-[1280px] px-5 sm:px-8 lg:px-12";
const footerLink = "inline-flex min-h-11 items-center rounded-sm text-sm text-on-primary/75 transition-colors hover:text-on-primary hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-on-primary";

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
  {
    name: "Compare the options",
    body: "Bring the finishes and products you’re discussing into one selection. Compare them side by side without jumping between catalogues and product sheets.",
    image: "compare",
  },
  {
    name: "Confirm what gets quoted",
    body: "Ask which products and finishes the customer wants priced. Keep the agreed options, SKUs, and notes together for your quoting process.",
    image: "select",
  },
  {
    name: "Keep the conversation going",
    body: "If a decision needs to wait, share the selection. Your customer can review the options later, and your team has a record of what was discussed.",
    image: "share",
  },
];

const audiences = [
  ["Kitchens", "Compare cabinet fronts, worktops, handles, and finishes in the same selection."],
  ["Bathrooms", "Bring vanities, fixtures, tiles, and finishes together during the appointment."],
  ["Custom cabinetry", "Narrow down profiles, wood species, materials, and finishes before you price the work."],
  ["Tiles and flooring", "Compare patterns, colours, and materials across the options your customer is considering."],
];

const planIncludes = [
  ["Product library", "Organise products, photos, SKUs, materials, and finishes."],
  ["Side-by-side comparison", "Compare up to three products or finishes at a time."],
  ["Customer selections", "Keep the products discussed, agreed options, and product notes together."],
  ["Shareable selections", "Send one link so the customer can revisit the options still open."],
  ["Sales workspace", "Review the shortlist and open the selection to see its notes."],
  ["Selection activity", "See recorded opens and revisits for shared selections."],
  ["Account-free customer access", "Customers can open the link and contribute without signing up."],
  ["Use your existing quoting tool", "Take the products and finishes from Vizora into your quoting process."],
];

const valueComparisons = [
  ["Comparing samples across product sheets", "Options compared side by side"],
  ["Looking up SKUs when preparing the quote", "Agreed products and finishes in one shortlist"],
  ["Sending individual product pictures", "One shareable selection"],
  ["Reconstructing the conversation later", "The selection and notes from the visit"],
  ["Asking which options the customer wanted", "A record of the customer’s selected options"],
];

const setupSteps = [
  ["Set up your showroom", "Create your account and add your showroom name."],
  ["Add the products you’ll be showing", "Start with the finishes, materials, and products for your next visit."],
  ["Build your first selection", "Confirm what the customer wants quoted. Share a link they can open without an account if they need more time."],
];

const questions = [
  ["Do customers need to create an account?", "No. They can open the link in a browser, compare products, save choices, and add notes without signing up."],
  ["Can I use Vizora with my existing quoting software?", "Yes. Use the saved product names, SKUs, finishes, and notes to prepare the quote in your existing software."],
  ["Can I upload my existing products and images?", "Yes. Add products individually and upload their photos. You can include the SKU, material, and finish for each product."],
  ["Can customers share a selection with a partner?", "Yes. Anyone with the link can view the selection and contribute to its shared shortlist and product notes."],
  ["Can I use Vizora for more than kitchens and bathrooms?", "Yes. Build selections from the products you sell, including cabinetry, tiles, flooring, and other showroom ranges."],
  ["What happens when I share a selection?", "The customer gets one link to review the exact products you discussed. Their saved choices and notes stay with the selection, and your team can review recorded opens and revisits."],
  ["What does the $99/month subscription include?", "The planned subscription is $99 USD per showroom per month. It includes the product library, comparisons, shareable selections, shared shortlists and notes, and recorded selection activity."],
  ["Can I start without a credit card?", "Yes. You can create your account, add products, and build a selection without entering payment details."],
  ["Does Vizora generate quotations?", "No. Vizora organises the customer’s product choices. Your team handles measurements, pricing, costing, and the quote in its existing tools."],
  ["Can Vizora guarantee more closed projects?", "No. Vizora reduces the work of confirming and recalling product choices. Sales outcomes depend on your products, prices, sales process, and customer decisions."],
];

function Wordmark() {
  return (
    <Link href="/" aria-label="Vizora home" className={`${styles.wordmark} inline-flex min-h-11 items-center gap-2 leading-none text-current`}>
      <Image src="/brand/vizora-mark.svg" alt="" width={28} height={28} />
      Vizora
    </Link>
  );
}

function TryButton() {
  return (
    <Button asChild variant="ink" className={`${styles.primary} h-12 rounded-lg px-4 text-sm`}>
      <Link href={signup}>Set up your showroom <ArrowRight size={16} aria-hidden="true" /></Link>
    </Button>
  );
}

function MarketingFooter() {
  return (
    <footer className="bg-ink text-on-primary">
      <div className={container}>
        <div className="grid gap-7 py-9 sm:gap-10 sm:py-12 md:grid-cols-[minmax(0,1fr)_minmax(18rem,0.8fr)] lg:gap-16">
          <p className="max-w-[30ch] text-base leading-relaxed text-on-primary/75 lg:text-lg">
            Help customers choose finishes and give your sales team a clear record to quote from.
          </p>
          <nav aria-label="Footer navigation" className="grid grid-cols-2 gap-x-4 sm:gap-x-8">
            <div>
              <h2 className="text-sm font-semibold">Product</h2>
              <ul className="mt-1" role="list">
                <li><a className={footerLink} href="#demo">Interactive demo</a></li>
                <li><a className={footerLink} href="#how-it-works">How it works</a></li>
                <li><a className={footerLink} href="#pricing">Pricing</a></li>
              </ul>
            </div>
            <div>
              <h2 className="text-sm font-semibold">Showrooms</h2>
              <ul className="mt-1" role="list">
                <li><a className={footerLink} href="#built-for">Who it’s for</a></li>
                <li><a className={footerLink} href="#faq">FAQ</a></li>
                <li><Link className={footerLink} href="/login">Sign in</Link></li>
              </ul>
            </div>
          </nav>
        </div>
        <div className="flex min-h-16 flex-wrap items-center justify-between gap-x-4 border-t border-on-primary/20 py-1">
          <small className="text-xs text-on-primary/75">© Vizora</small>
          <a href="#top" className={`${footerLink} gap-2`}>
            Back to top <ArrowUp size={14} aria-hidden="true" />
          </a>
        </div>
        <div className="@container pt-1 pb-3 sm:pb-5">
          <Link
            href="/"
            aria-label="Vizora home"
            className={`${styles.footerWordmark} block rounded-sm text-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-on-primary`}
          >
            <span className={styles.footerWordmarkText}>VIZORA</span>
          </Link>
        </div>
      </div>
    </footer>
  );
}

export default function HomePage() {
  return (
    <div className={`${styles.site} ${marketingSans.variable}`}>
      <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-4 focus:z-50 focus:bg-surface-soft focus:p-3">Skip to content</a>
      <header id="top" className={styles.masthead}>
        <div className={`${container} flex min-h-16 items-center justify-between gap-3 sm:min-h-[72px]`}>
          <Wordmark />
          <nav aria-label="Main navigation" className="flex items-center gap-4 text-sm font-medium text-body sm:gap-8">
            <a className="hidden min-h-11 items-center hover:text-ink sm:inline-flex" href="#how-it-works">How it works</a>
            <a className="inline-flex min-h-11 items-center hover:text-ink" href="#demo">Demo</a>
            <a className="inline-flex min-h-11 items-center hover:text-ink" href="#pricing">Pricing</a>
          </nav>
          <Link href="/login" className="inline-flex min-h-11 items-center whitespace-nowrap rounded-lg text-sm font-semibold hover:text-[var(--accent-hover)] sm:border sm:border-hairline sm:px-3.5">Sign in</Link>
        </div>
      </header>

      <main id="main-content" tabIndex={-1}>
        <section className={`${container} ${styles.hero}`}>
          <div className={styles.heroCopy}>
            <p className={styles.heroLabel}>Product selection for independent showrooms</p>
            <h1 className={styles.heroTitle}>Get to a quote during the showroom visit.</h1>
            <p className={styles.heroDescription}>
              Compare finishes with your customer, confirm what they want priced, and leave the appointment with a selection your team can quote from.
            </p>
            <p className="mt-3 max-w-[42ch] text-sm leading-6 text-body">
              When a decision needs more time, share the options and pick up where the conversation left off.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 sm:mt-8">
              <TryButton />
              <a href="#demo" className={styles.heroLink}>Try the interactive demo <ArrowDown size={15} aria-hidden="true" /></a>
            </div>
            <p className="mt-3 text-sm text-body">No payment required to get started.</p>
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

        <section id="demo" aria-labelledby="demo-title" className={`${container} scroll-mt-6 max-sm:px-0`}>
          <div className="bg-ink px-4 py-7 sm:rounded-2xl sm:p-8 lg:p-10">
            <div className="mb-6 grid gap-3 sm:mb-8 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)] lg:items-end lg:gap-10">
              <h2 id="demo-title" className={`${styles.display} max-w-[22ch] text-on-primary`}>Know what to quote before the customer leaves.</h2>
              <p className="max-w-[43ch] text-sm leading-relaxed text-on-primary/80 sm:text-base lg:justify-self-end">
                Give the team one record of what the customer chose, the exact SKU and finish, and which choices still need an answer.
              </p>
            </div>
            <ProductShowcase />
          </div>
        </section>

        <section id="how-it-works" aria-labelledby="workflow-title" className={`${container} scroll-mt-6 py-12 sm:py-16 lg:py-20`}>
          <h2 id="workflow-title" className={styles.display}>From samples to a quote-ready selection</h2>
          <ol className="mt-6 grid gap-4 md:grid-cols-3 lg:gap-5">
            {workflow.map(({ name, body, image }, index) => (
              <li key={name} className="flex min-w-0 flex-col rounded-xl border border-hairline bg-surface-soft p-3 sm:p-4">
                <div className="relative aspect-[8/5] overflow-hidden rounded-lg bg-surface-card">
                  <Image
                    src={`/showroom/demo-${image}.webp`}
                    alt=""
                    fill
                    unoptimized
                    className="object-contain object-center p-2"
                  />
                </div>
                <div className="px-1 pt-4 pb-2">
                  <h3 className="flex items-baseline gap-2.5 text-base font-semibold text-ink">
                    <span className="font-mono text-sm tabular-nums text-[var(--accent-hover)]" aria-hidden="true">0{index + 1}</span>
                    {name}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-body">{body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="comparison-title" className="border-y border-hairline bg-surface-card">
          <div className={`${container} grid gap-6 py-12 sm:py-16 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:items-center lg:gap-12`}>
            <div>
              <h2 id="comparison-title" className={styles.display}>Keep the details you need to quote</h2>
              <table className="mt-6 w-full table-fixed overflow-hidden rounded-xl bg-surface-soft text-left text-sm leading-5">
                <thead>
                  <tr>
                    <th scope="col" className="border-b border-hairline px-3 py-3 text-body sm:px-4">Without Vizora</th>
                    <th scope="col" className="border-b border-hairline bg-[var(--accent-soft)] px-3 py-3 text-[var(--accent-hover)] sm:px-4">With Vizora</th>
                  </tr>
                </thead>
                <tbody>
                  {valueComparisons.map(([without, withVizora]) => (
                    <tr key={without} className="not-last:border-b not-last:border-hairline">
                      <td className="px-3 py-3 align-top text-body sm:px-4">{without}</td>
                      <td className="px-3 py-3 align-top font-medium text-ink sm:px-4">{withVizora}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <figure className="overflow-hidden rounded-xl border border-hairline-strong bg-surface-soft shadow-sm">
              <Image
                src="/showroom/demo-sales.webp"
                alt="Vizora sample Sales workspace showing Natural Oak Shaker, SKU CAB-101, ready to price and a customer note about reviewing Olive Shaker for the pantry."
                width={848}
                height={493}
                unoptimized
                className="h-auto w-full"
              />
              <figcaption className="flex flex-wrap items-center justify-between gap-x-3 border-t border-hairline px-4 py-1 text-sm text-body">
                <span>Sample Sales workspace</span>
                <a href="#demo" className={styles.heroLink}>Try the interactive demo <ArrowDown size={15} aria-hidden="true" /></a>
              </figcaption>
            </figure>
          </div>
        </section>

        <section id="built-for" aria-labelledby="built-for-title" className={`${container} scroll-mt-6 py-12 sm:py-16`}>
          <h2 id="built-for-title" className={styles.display}>Designed around the products you sell</h2>
          <p className="mt-3 text-sm leading-6 text-body">Build your library around the products and finishes your showroom carries.</p>
          <dl className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {audiences.map(([name, detail]) => (
              <div key={name} className="rounded-lg border border-hairline bg-surface-soft p-4">
                <dt className="font-semibold text-ink">{name}</dt>
                <dd className="mt-1 text-sm leading-6 text-body">{detail}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="pricing" aria-labelledby="pricing-title" className="scroll-mt-6 border-y border-hairline bg-surface-card">
          <div className={`${container} py-12 sm:py-16`}>
            <h2 id="pricing-title" className={styles.display}>Is Vizora worth $99 a month?</h2>
            <p className="mt-3 max-w-[60ch] leading-7 text-body">
              Give the sales team one workspace for the products they show, the choices they quote, and the decisions they follow up on.
            </p>

            <div className="mt-6 grid overflow-hidden rounded-2xl border border-hairline-strong bg-surface-soft shadow-sm lg:grid-cols-[minmax(0,0.78fr)_minmax(0,1.22fr)]">
              <div className="flex flex-col border-b border-hairline bg-[var(--accent-soft)] p-5 sm:p-7 lg:border-r lg:border-b-0 lg:p-8">
                <h3 className="text-base font-semibold text-ink">Showroom workspace</h3>
                <p className="mt-4 inline-flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                  <span className="text-5xl leading-none font-semibold tracking-tight text-ink sm:text-6xl">$99</span>
                  <span className="text-sm font-medium text-body">USD per showroom / month</span>
                </p>
                <p className="mt-3 text-sm text-body">Planned subscription</p>
                <div className="mt-6 lg:mt-auto lg:pt-6">
                  <TryButton />
                  <p className="mt-2.5 text-sm text-body">No payment required to get started.</p>
                </div>
              </div>

              <div className="p-5 sm:p-7 lg:p-8">
                <h3 className="text-xl font-semibold tracking-tight text-ink">What’s included</h3>
                <dl className="mt-4 grid gap-x-6 gap-y-4 sm:grid-cols-2">
                  {planIncludes.map(([name, detail]) => (
                    <div key={name} className="relative pl-6">
                      <Check size={15} className="absolute top-0.5 left-0 text-[var(--accent-hover)]" aria-hidden="true" />
                      <dt className="text-sm font-semibold text-ink">{name}</dt>
                      <dd className="mt-1 text-sm leading-6 text-body">{detail}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          </div>
        </section>

        <section aria-labelledby="setup-title" className={`${container} py-12 sm:py-16`}>
          <h2 id="setup-title" className={styles.display}>Start with your next appointment</h2>
          <p className="mt-3 text-sm leading-6 text-body">Start free and keep using your existing quoting tool.</p>
          <ol className="mt-5 grid gap-4 md:grid-cols-3">
            {setupSteps.map(([name, body], index) => (
              <li key={name} className="flex items-start gap-3 border-t border-hairline-strong pt-4">
                <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-md bg-[var(--accent-soft)] font-mono text-xs font-semibold text-[var(--accent-hover)]">{index + 1}</span>
                <div>
                  <h3 className="text-sm font-semibold text-ink">{name}</h3>
                  <p className="mt-1 text-sm leading-6 text-body">{body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section id="faq" aria-labelledby="faq-title" className={`${container} scroll-mt-6`}>
          <div className="grid gap-7 border-t border-hairline pt-9 pb-12 sm:pt-12 sm:pb-16 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] lg:gap-16">
            <h2 id="faq-title" className={styles.display}>Frequently asked questions</h2>
            <div className="divide-y divide-hairline border-y border-hairline">
              {questions.map(([question, answer]) => (
                <details key={question} className="group">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 rounded-sm py-3 font-medium hover:text-[var(--accent-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-hover)] [&::-webkit-details-marker]:hidden">
                    {question}
                    <Plus size={17} className="shrink-0 transition-transform group-open:rotate-45 motion-reduce:transition-none" aria-hidden="true" />
                  </summary>
                  <p className="max-w-[60ch] pb-4 leading-7 text-body">{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className={`${container} pb-8 sm:pb-12`}>
          <div className="flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-hairline bg-[var(--accent-soft)] p-5 sm:p-8 lg:p-10">
            <div>
              <h2 className={`${styles.display} max-w-[24ch]`}>Try Vizora in your next appointment.</h2>
              <p className="mt-2 text-sm leading-6 text-body">Start free. No payment required.</p>
            </div>
            <TryButton />
          </div>
        </section>
      </main>

      <MarketingFooter />
    </div>
  );
}
