import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowRight, ArrowUp, Check, Plus } from "lucide-react";
import { ProductShowcase } from "@/components/marketing/product-showcase";
import { Button } from "@/components/ui/button";
import { getMarketingOrigin } from "@/lib/marketing-url";
import { marketingSans } from "./marketing-font";
import styles from "./marketing.module.css";
import { ProductPreview } from "@/components/marketing/product-preview";
import HowItWorks from "@/components/marketing/how-it-works";
import CostOfLostDetails from "@/components/marketing/cost-of-lost-details";

const title = "Showroom Sales and Product Selection Software";
const description = "Compare finishes with customers during the showroom visit and keep their choices in one record your team can quote from. Share the selection when a decision needs to wait.";
const origin = getMarketingOrigin();
const signup = "/login?mode=signup";
const container = "mx-auto w-full max-w-[1280px] px-5 sm:px-8 lg:px-12";
const footerLink = "inline-flex min-h-11 items-center rounded-sm text-sm text-on-primary/75 transition-colors hover:text-on-primary hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-on-primary";


// Single source of truth for the price. Used in the pricing heading, card and FAQ.
const price = "$59";
// TODO: change to match reality. "Planned subscription" reads as "not ready" to buyers.
const planStatus = "Planned subscription";

// TODO: fill these in once the pages exist. Empty values are hidden from the footer,
// so nothing links to a 404.
const privacyHref = "";
const termsHref = "";
const contactHref = ""; // e.g. "mailto:you@yourdomain.com"
const legalCandidates: [string, string][] = [
  ["Privacy", privacyHref],
  ["Terms", termsHref],
  ["Contact", contactHref],
];
const legalLinks = legalCandidates.filter(([, href]) => href !== "");
const year = new Date().getFullYear();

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

const navLink =
  "inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-body " +
  "transition-colors duration-150 hover:bg-black/5 hover:text-ink " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] " +
  "focus-visible:ring-offset-2 motion-reduce:transition-none sm:min-h-10";

const ctaLink =
  "inline-flex min-h-11 items-center whitespace-nowrap rounded-lg bg-[var(--accent)] px-4 " +
  "text-sm font-semibold text-white shadow-sm transition-all duration-150 " +
  "hover:bg-[var(--accent-hover)] hover:shadow-md active:scale-[0.98] " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] " +
  "focus-visible:ring-offset-2 motion-reduce:transition-none sm:min-h-10";

const workflow = [
  {
    name: "Put the options in front of them together",
    today: "Flipping between catalogues, product sheets and your phone while the customer waits.",
    body: "Pull the finishes and products you're discussing into one selection and compare them side by side. The conversation stays on the customer's choice, not on finding the next PDF.",
    image: "compare",
    alt: "Finishes and products compared side by side in one selection",
  },
  {
    name: "Pin down exactly what gets quoted",
    today: "'The grey one, I think' scribbled on a notepad, then guessed at when you quote.",
    body: "Mark the products and finishes the customer wants priced. The agreed options, SKUs and notes stay together, so your quote is built from what was chosen, not from memory.",
    image: "select",
    alt: "Confirmed products, SKUs and notes ready for quoting",
  },
  {
    name: "When they say 'let me think', the sale doesn't go quiet",
    today: "Photos sent over WhatsApp, buried within a day, with no record of what was discussed.",
    body: "Send the selection as one link. They review it at home with whoever else decides, and you and your team can see exactly what was discussed when they come back.",
    image: "share",
    alt: "Shared selection link the customer can review later",
  },
];

const planIncludes = [
  ["Send one link, no signup", "Share the shortlist on WhatsApp. Customers open it on their phone with no app or account."],
  ["Know when to follow up", "See when a customer reopens their shortlist, so you call while they're still deciding."],
  ["Compare three at a time", "Put products or finishes side by side so the customer decides in the showroom, not a week later."],
  ["Notes stay with the choice", "What you discussed, what they agreed, what's still open. One place instead of scattered chats."],
];

const valueComparisons = [
  ["Comparing samples across product sheets", "Options compared side by side"],
  ["Looking up SKUs when preparing the quote", "Agreed products and finishes in one shortlist"],
  ["Sending individual product pictures", "One shareable selection"],
  ["Reconstructing the conversation later", "The selection and notes from the visit"],
  ["Asking which options the customer wanted", "A record of the customer’s selected options"],
];

// Ordered by objection weight: the questions that block signup come first.
const questions = [
  ["Does Vizora generate quotations?", "No. Vizora organises the customer’s product choices. Your team handles measurements, pricing, costing, and the quote in its existing tools."],
  ["Can I start without a credit card?", "Yes. You can create your account, add products, and build a selection without entering payment details."],
  // TODO: if Vizora has an export or integration, say so here. Otherwise this answer stands.
  ["Can I use Vizora with my existing quoting software?", "Yes, alongside it. Vizora doesn’t replace your quoting software. Your team uses the saved product names, SKUs, finishes, and notes to prepare the quote there."],
  ["Do customers need to create an account?", "No. They can open the link in a browser, compare products, save choices, and add notes without signing up."],
  ["What happens when I share a selection?", "The customer gets one link to review the exact products you discussed. Their saved choices and notes stay with the selection, and your team can review recorded opens and revisits."],
  [`What does the ${price}/month subscription include?`, `The planned subscription is ${price} USD per showroom per month. It includes the product library, comparisons, shareable selections, shared shortlists and notes, and recorded selection activity.`],
  ["Can I upload my existing products and images?", "Yes. Add products individually and upload their photos. You can include the SKU, material, and finish for each product."],
  ["Can customers share a selection with a partner?", "Yes. Anyone with the link can view the selection and contribute to its shared shortlist and product notes."],
  ["Can I use Vizora for more than kitchens and bathrooms?", "Yes. Build selections from the products you sell, including cabinetry, tiles, flooring, and other showroom ranges."],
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
      <Link href={signup}>Start free <ArrowRight size={16} aria-hidden="true" /></Link>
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
          <div className="flex flex-wrap items-center gap-x-5">
            <small className="text-xs text-on-primary/75">© {year} Vizora</small>
            {legalLinks.map(([name, href]) => (
              <Link key={name} href={href} className={footerLink}>{name}</Link>
            ))}
          </div>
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

          <nav aria-label="Main navigation" className="flex items-center gap-1 sm:gap-2">
            <a className={`${navLink} hidden sm:inline-flex`} href="#how-it-works">How it works</a>
            <a className={navLink} href="#demo">Demo</a>
            <a className={navLink} href="#pricing">Pricing</a>
          </nav>

          <div className="flex items-center gap-1 sm:gap-2">
            <Link href="/login" className={`${navLink} hidden sm:inline-flex`}>Sign in</Link>
            <Link href={signup} className={ctaLink}>Start free</Link>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1}>
        <section className={`${container} ${styles.hero}`}>
          <div className={styles.heroCopy}>
            <p className={styles.heroLabel}>Product selection for independent showrooms</p>
            <h1 className={styles.heroTitle}>Leave the showroom visit knowing what to quote.</h1>
            <p className={styles.heroDescription}>
              Compare finishes with your customer and confirm what they want priced, so your team has one selection to quote from. If a decision needs more time, share it and pick up where you left off.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3 sm:mt-8">
              <Button asChild variant="ink" className={`${styles.primary} h-12 rounded-lg px-4 text-sm`}>
                <a href="#demo">Try the interactive demo <ArrowDown size={16} aria-hidden="true" /></a>
              </Button>
              <Link href={signup} className={styles.heroLink}>Start free <ArrowRight size={15} aria-hidden="true" /></Link>
            </div>
            <p className="mt-3 text-sm text-body">No payment required to get started.</p>
          </div>
          <div className={styles.heroPhoto}>
            {/* <Image
              src="/showroom/workshop-interior.webp"
              alt="Sunlit kitchen showroom with oak cabinets and a honed limestone island"
              fill
              preload
              unoptimized
              className="object-cover"
            /> */}
            <ProductPreview />
          </div>
        </section>

        {/* Paste in place of the existing #demo section. Assumes `container` and `styles` already exist in the page file. */}
        <section id="demo" aria-labelledby="demo-title" className={`${container} scroll-mt-6 max-sm:px-0`}>
          <div className="bg-ink px-4 py-7 sm:rounded-2xl sm:p-8 lg:p-10">
            <div className="mb-6 grid gap-3 sm:mb-8 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)] lg:items-end lg:gap-10">
              <h2 id="demo-title" className={`${styles.display} max-w-[22ch] text-on-primary`}>
                Know what to quote before the customer leaves.
              </h2>
              <p className="max-w-[43ch] text-sm leading-relaxed text-on-primary/80 sm:text-base lg:justify-self-end">
                Hand the customer a tablet or send a link. As they choose, your team gets one record: the exact SKU, the
                finish, the notes you took, and which choices still need an answer.
              </p>
            </div>
            <ProductShowcase />
          </div>
        </section>

        

         <HowItWorks containerClassName={container} headingClassName={styles.display} />
         <CostOfLostDetails container={container} headingClassName={styles.display} />
        

      <section id="built-for" aria-labelledby="built-for-title" className={`${container} scroll-mt-6 py-10 sm:py-12`}>
  <h2 id="built-for-title" className={styles.display}>Customers choose only what you can supply</h2>
  <p className="mt-3 max-w-[60ch] text-sm leading-6 text-body sm:text-base sm:leading-7">
    A supplier catalogue shows everything a brand makes. Your showroom carries a fraction of it. Your
    Vizora library holds only the products you display, stock or are willing to order, so every
    selection a customer marks is something you can price and deliver.
  </p>

  <div className="mt-6 grid gap-3 sm:grid-cols-2">
    <div className="rounded-xl border border-hairline bg-surface-soft p-4">
      <p className="text-xs font-medium text-body">Supplier catalogue</p>
      <p className="mt-1 text-sm text-body">Every finish, every size, including items you don’t carry.</p>
    </div>
    <div className="rounded-xl border border-hairline-strong bg-[var(--accent-soft)] p-4">
      <p className="text-xs font-medium text-[var(--accent-hover)]">Your Vizora library</p>
      <p className="mt-1 text-sm font-medium text-ink">Only your range, so every selection is quotable.</p>
    </div>
  </div>

  <ul className="mt-4 flex flex-wrap gap-2" aria-label="Availability status you can set per product">
    {["On display", "In stock", "Order on request"].map((status) => (
      <li key={status} className="rounded-full border border-hairline bg-surface-soft px-3 py-1 text-sm text-body">
        {status}
      </li>
    ))}
  </ul>
</section>

       <section id="pricing" aria-labelledby="pricing-title" className="scroll-mt-6 border-y border-hairline bg-surface-card">
  <div className={`${container} py-12 sm:py-16`}>
    <h2 id="pricing-title" className={styles.display}>
      Stop losing customers between the showroom visit and the quote
    </h2>
    <p className="mt-3 max-w-[60ch] leading-7 text-body">
      Customers see ten finishes, leave, and forget which three they liked. Vizora gives
      them one link to their shortlist, and tells you when they open it again.
    </p>

    <div className="mt-6 grid overflow-hidden rounded-2xl border border-hairline-strong bg-surface-soft shadow-sm lg:grid-cols-[minmax(0,0.78fr)_minmax(0,1.22fr)]">
      <div className="flex flex-col border-b border-hairline bg-[var(--accent-soft)] p-5 sm:p-7 lg:border-r lg:border-b-0 lg:p-8">
        <h3 className="text-base font-semibold text-ink">Showroom plan</h3>
        <p className="mt-4 inline-flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <span className="text-5xl leading-none font-semibold tracking-tight text-ink sm:text-6xl">{price}</span>
          <span className="text-sm font-medium text-body">per showroom / month</span>
        </p>
        <p className="mt-3 text-sm text-body">{planStatus}</p>
        <div className="mt-6 lg:mt-auto lg:pt-6">
          <TryButton />
          <p className="mt-2.5 text-sm text-body">
            No payment needed to start. 
          </p>
        </div>
      </div>

      <div className="p-5 sm:p-7 lg:p-8">
        <h3 className="text-xl font-semibold tracking-tight text-ink">What you get</h3>
        <dl className="mt-4 grid gap-x-6 gap-y-4 sm:grid-cols-2">
          {planIncludes.map(([name, detail]) => (
            <div key={name} className="relative pl-6">
              <Check size={15} className="absolute top-0.5 left-0 text-[var(--accent-hover)]" aria-hidden="true" />
              <dt className="text-sm font-semibold text-ink">{name}</dt>
              <dd className="mt-1 text-sm leading-6 text-body">{detail}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 border-t border-hairline pt-4 text-sm leading-6 text-body">
          Also included: a product library with photos, SKUs, materials and finishes. It
          works alongside the quoting tool you already use, so there&apos;s nothing to switch.
        </p>
      </div>
    </div>
  </div>
</section>
        <section id="faq" aria-labelledby="faq-title" className={`${container} scroll-mt-6`}>
          <div className="grid gap-7 pt-12 pb-12 sm:pt-16 sm:pb-16 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] lg:gap-16">
            <h2 id="faq-title" className={styles.display}>Frequently asked questions</h2>
            <div className="divide-y divide-hairline border-y border-hairline">
              {questions.map(([question, answer], index) => (
                <details key={question} className="group" open={index === 0}>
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
              <p className="mt-2 max-w-[48ch] text-sm leading-6 text-body">
                Add a few products, build a selection, and share the link if the customer needs more time.
              </p>
            </div>
            <TryButton />
          </div>
        </section>
      </main>

      <MarketingFooter />
    </div>
  );
}