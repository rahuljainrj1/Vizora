import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  Images,
  Layers3,
  Link2,
  ListChecks,
  MessageSquare,
  Repeat2,
  Scale,
} from "lucide-react";
import { ProductShowcase } from "@/components/marketing/product-showcase";
import { demoSelectionPath, sampleOverview } from "@/components/marketing/sample-selection";
import { SessionOverview } from "@/components/sessions/session-overview";
import { Button } from "@/components/ui/button";

const description = "Give customers one link to compare, shortlist, and revisit showroom products. See how they engage before you follow up.";
const title = "Product selection and sales follow-up for independent showrooms";
const signup = "/login?mode=signup";
const container = "mx-auto w-full max-w-[1280px] px-5 sm:px-8 lg:px-12";
const heading = "text-balance text-[clamp(2rem,4.2vw,3.55rem)] font-semibold leading-[1.05] tracking-[-0.06em]";
const primary = "h-12 rounded-xl border-[#5140bc] bg-[#5140bc] px-5 text-sm text-white hover:border-[#3b2a9d] hover:bg-[#3b2a9d]";
const secondary = "h-12 rounded-xl border-[#d9d5e8] bg-white px-5 text-sm text-[#252131] hover:border-[#7466cb] hover:bg-[#f6f3ff]";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title: `Vizora | ${title}`, description, type: "website" },
};

const problems = [
  { Icon: Images, title: "Photos lose their context", body: "Customers leave with a camera roll full of options and forget which finish, material, or product they liked." },
  { Icon: Repeat2, title: "Decisions happen later", body: "Partners and family members need to weigh in. Days later, everyone is looking for the right photos and details." },
  { Icon: MessageSquare, title: "Follow-up starts from scratch", body: "Your team rebuilds lists from messages and notes, with little visibility into which options the customer came back to." },
];

const workflow = [
  { Icon: ListChecks, title: "Create a selection", body: "Pick the products you discussed from your showroom library." },
  { Icon: Link2, title: "Send one link", body: "Share it by WhatsApp, QR code, or your usual messaging channel." },
  { Icon: Scale, title: "Compare and shortlist", body: "Customers compare finishes and materials side by side and save their favourites." },
  { Icon: Repeat2, title: "Revisit together", body: "Customers can reopen the same link, add notes, or send it to a partner." },
  { Icon: MessageSquare, title: "Follow up with context", body: "Check opens, revisits, and shortlist activity before discussing revisions or a quote." },
];

const uses = [
  { name: "Kitchen showrooms", image: "kitchen", alt: "Kitchen showroom with a stone island and oak cabinetry", body: "Keep cabinet fronts, worktops, and hardware from a design appointment together in one selection." },
  { name: "Bathroom showrooms", image: "bathroom", alt: "Bathroom showroom with a timber vanity and warm stone", body: "Help customers review vanities, fixtures, and finishes with a partner before they decide." },
  { name: "Cabinetry businesses", image: "cabinetry", alt: "Custom cabinet showroom with a wall of finish samples", body: "Give clients a shortlist of door profiles, wood species, and finishes to review before a quote." },
];

const benefits = [
  "Reuse product images and details for each showroom visit.",
  "Keep each customer’s selection and shortlist together.",
  "Give customers one link they can come back to on their phone.",
  "Start follow-up with activity from the customer’s selection.",
  "Let partners review the same options and leave notes together.",
];

const questions = [
  ["Is Vizora a CRM?", "Vizora handles product selection and post-visit follow-up. Use it alongside the tools you already use to manage contacts, sales pipelines, and quotes."],
  ["Do customers need to create an account?", "Customers open their selection in a browser and can compare products, save favourites, and add notes without creating an account."],
  ["Can customers share selections with a partner?", "Yes. Customers can copy and forward the same link. Anyone with the link can open the selection and contribute to its shared shortlist and notes."],
  ["Can I upload my existing products?", "Yes. Add products to your library with their SKU, name, photos, material, and finish. Products are entered individually in the workspace."],
  ["How does my sales team use Vizora?", "A salesperson picks the products discussed during the visit and sends the customer a selection link. Before following up, they can check the session’s opens, revisits, and shortlisted products."],
  ["Is it suitable for small showrooms?", "Yes. Vizora is designed for independent showrooms where a small team handles appointments, product choices, and follow-up."],
  ["What happens after a customer receives their link?", "They can open it on a phone or computer, compare up to three products at a time, save favourites, and add notes. They can return to the same link whenever they want to review their choices."],
];

function Wordmark() {
  return (
    <Link href="/" aria-label="Vizora home" className="inline-flex items-center gap-2.5 text-xl font-bold tracking-[-0.06em]">
      <span className="grid size-8 place-items-center rounded-[9px] bg-[#5140bc] text-white">
        <Layers3 size={18} strokeWidth={2.2} aria-hidden="true" />
      </span>
      Vizora
    </Link>
  );
}

function TryButton({ className = "" }: { className?: string }) {
  return (
    <Button asChild className={`${primary} ${className}`}>
      <Link href={signup}>Try Vizora <ArrowRight size={16} aria-hidden="true" /></Link>
    </Button>
  );
}

function SalesPreview({ hero = false }: { hero?: boolean }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-[#ddd7ef] bg-[#faf9ff] shadow-[0_20px_50px_-28px_#36248670]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e7e2f5] bg-white px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#3c3454]">
          <span className="grid size-6 place-items-center rounded-md bg-[#ece8fc] text-[#5140bc]">
            <Layers3 size={13} aria-hidden="true" />
          </span>
          Vizora workspace
        </div>
        <span className="rounded-full bg-[#f0eefa] px-2.5 py-1 text-[11px] font-medium text-[#574981]">Sample data</span>
      </div>
      <div className="p-3.5 sm:p-5">
        <p className="mb-3 text-base font-semibold tracking-tight sm:text-lg">Customer sessions</p>
        <SessionOverview session={sampleOverview} />
        {!hero && (
          <Button asChild variant="outline" className={`${secondary} mt-4 h-10 text-xs`}>
            <Link href={demoSelectionPath}>Open customer link <ArrowUpRight size={15} aria-hidden="true" /></Link>
          </Button>
        )}
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#fcfbf8] text-[#222033]">
      <header className="border-b border-[#eae7ef] bg-[#fcfbf8]">
        <div className={`${container} flex min-h-[72px] flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3`}>
          <Wordmark />
          <nav aria-label="Main navigation" className="order-last flex w-full flex-wrap justify-center gap-x-6 gap-y-2 border-t border-[#eae7ef] pt-3 text-sm font-medium text-[#514d61] md:order-none md:w-auto md:border-0 md:pt-0 lg:gap-x-9">
            <a href="#how-it-works" className="hover:text-[#4331a2]">How it works</a>
            <a href="#demo" className="hover:text-[#4331a2]">Demo</a>
            <a href="#pricing" className="hover:text-[#4331a2]">Pricing</a>
            <a href="#faq" className="hover:text-[#4331a2]">FAQ</a>
          </nav>
          <div className="flex items-center gap-3 sm:gap-5">
            <Link href="/login" className="text-sm font-semibold hover:text-[#4331a2]">Sign in</Link>
            <TryButton className="h-10 px-3.5" />
          </div>
        </div>
      </header>

      <main>
        <section className="border-b border-[#eae7ef] bg-[#fcfbf8]">
          <div className={`${container} grid items-center gap-10 py-14 sm:py-19 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:gap-10 lg:py-24`}>
            <div>
              <p className="mb-5 text-sm font-semibold text-[#5140a8]">For independent showrooms</p>
              <h1 className="max-w-[12ch] text-[clamp(2.9rem,5.35vw,5.3rem)] font-semibold leading-[0.99] tracking-[-0.075em]">
                Keep the showroom visit <span className="text-[#5140bc]">going.</span>
              </h1>
              <p className="mt-6 max-w-[44ch] text-base leading-7 text-[#555365] sm:text-lg sm:leading-8">
                Give customers one link to compare, shortlist, and revisit the products they liked. Follow up knowing which options they saved.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <TryButton />
                <Button asChild variant="outline" className={secondary}>
                  <a href="#demo">View demo <ArrowDown size={15} aria-hidden="true" /></a>
                </Button>
              </div>
            </div>
            <div className="min-w-0 rounded-[1.75rem] border border-[#e6dff7] bg-[radial-gradient(ellipse_at_top_right,#f9eff6_0%,transparent_62%),linear-gradient(145deg,#ebe5fc,#e1dbf7)] p-4 sm:p-7">
              <SalesPreview hero />
              <Link href={demoSelectionPath} className="mt-4 flex items-center gap-3 rounded-xl border border-[#e3ddf3] bg-white px-3 py-2.5 text-sm font-medium shadow-sm hover:border-[#8d7ed9] sm:px-4">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#efebfc] text-[#5140bc]"><Link2 size={16} aria-hidden="true" /></span>
                <span className="min-w-0 grow">
                  <span className="block font-semibold">See what the customer receives</span>
                  <span className="block text-xs text-[#625773]">Westwood kitchen selection</span>
                </span>
                <ArrowUpRight size={17} className="shrink-0 text-[#5140bc]" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>

        <section id="problem" className="scroll-mt-8 border-b border-[#eeeaf2] bg-white py-16 sm:py-22">
          <div className={container}>
            <h2 className={`${heading} max-w-[19ch]`}>What happens after they walk out?</h2>
            <div className="mt-9 grid gap-4 md:grid-cols-3">
              {problems.map(({ Icon, title, body }) => (
                <article key={title} className="rounded-2xl border border-[#ebe7f1] bg-[#faf9fc] p-6">
                  <Icon className="mb-5 text-[#5140bc]" size={22} aria-hidden="true" />
                  <h3 className="text-lg font-semibold tracking-tight">{title}</h3>
                  <p className="mt-2 leading-7 text-[#555365]">{body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="how-it-works" className={`${container} scroll-mt-8 py-16 sm:py-22`}>
          <h2 className={heading}>From showroom visit to follow-up</h2>
          <ol className="mt-9 grid gap-x-5 gap-y-6 sm:grid-cols-2 lg:grid-cols-5">
            {workflow.map(({ Icon, title, body }, index) => (
              <li key={title} className="min-w-0 border-t border-[#ded8ec] pt-4">
                <div className="mb-4 flex items-center gap-3 text-[#5140a8]">
                  <span className="grid size-8 place-items-center rounded-full bg-[#ede8fb] text-xs font-bold">{index + 1}</span>
                  <Icon size={17} aria-hidden="true" />
                </div>
                <h3 className="font-semibold tracking-tight">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-[#555365]">{body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="demo" className="scroll-mt-8 border-y border-[#eae5f8] bg-[#f5f2fc] py-16 sm:py-22">
          <div className={`${container} grid gap-8 lg:grid-cols-[minmax(0,0.65fr)_minmax(0,1.35fr)] lg:items-start lg:gap-12`}>
            <div>
              <p className="mb-4 text-sm font-semibold text-[#5140a8]">Interactive demo</p>
              <h2 className={heading}>One selection, two views.</h2>
              <p className="mt-4 leading-7 text-[#555365]">See the activity a salesperson can check before following up, then open the customer link to try saving and comparing cabinet finishes.</p>
            </div>
            <ProductShowcase salesPreview={<SalesPreview />} />
          </div>
        </section>

        <section id="built-for" className={`${container} scroll-mt-8 py-16 sm:py-22`}>
          <h2 className={heading}>Built for independent showrooms</h2>
          <div className="mt-9 grid gap-5 md:grid-cols-3">
            {uses.map(({ name, image, alt, body }) => (
              <article key={name} className="overflow-hidden rounded-2xl border border-[#eae7ee] bg-white">
                <div className="relative aspect-[16/10] bg-[#e9e1da]">
                  <Image fill src={`/showroom/${image}.webp`} alt={alt} sizes="(min-width: 1280px) 380px, (min-width: 768px) 32vw, 100vw" className="object-cover" />
                </div>
                <div className="p-5 sm:p-6">
                  <h3 className="text-lg font-semibold tracking-tight">{name}</h3>
                  <p className="mt-2 leading-7 text-[#555365]">{body}</p>
                </div>
              </article>
            ))}
          </div>
          <p className="mt-5 text-sm leading-6 text-[#555365]">Tile and flooring showrooms can use the same workflow to compare colours, patterns, and finishes.</p>
        </section>

        <section className="border-y border-[#eae7ee] bg-white py-16 sm:py-22">
          <div className={`${container} grid gap-7 lg:grid-cols-2 lg:gap-12`}>
            <h2 className={`${heading} max-w-[17ch]`}>Less work to share. More context to follow up.</h2>
            <ul className="grid gap-4">
              {benefits.map((benefit) => (
                <li key={benefit} className="flex items-start gap-3 border-b border-[#eeeaf2] pb-4 leading-6 text-[#555365]">
                  <Check size={18} className="mt-0.5 shrink-0 text-[#5140bc]" aria-hidden="true" />
                  {benefit}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="pricing" className={`${container} grid scroll-mt-8 gap-8 py-16 sm:py-22 lg:grid-cols-2 lg:items-center lg:gap-12`}>
          <div>
            <h2 className={heading}>Simple pricing for a showroom.</h2>
            <p className="mt-4 max-w-[46ch] leading-7 text-[#555365]">Try a sample selection for free, or create a showroom account to build one with your own products.</p>
          </div>
          <article className="rounded-3xl border border-[#ded5f7] bg-[#f3effc] p-6 sm:p-8">
            <p className="text-sm font-semibold text-[#5140a8]">Planned Showroom plan</p>
            <h3 className="mt-3 flex flex-wrap items-baseline gap-2 font-medium text-[#555365]"><span className="text-5xl font-semibold tracking-[-0.07em] text-[#222033]">$99</span> USD per showroom / month</h3>
            <p className="mt-3 text-sm leading-6 text-[#555365]">Subscriptions are planned. You can create a showroom account today without payment.</p>
            <ul className="my-5 grid gap-2.5 text-sm text-[#3f3b51]">
              {["Product library and customer selection links", "Comparison, shared shortlists, and notes", "Selection activity and revisits"].map((item) => (
                <li className="flex gap-2" key={item}><Check size={16} className="shrink-0 text-[#5140bc]" aria-hidden="true" /> {item}</li>
              ))}
            </ul>
            <TryButton />
          </article>
        </section>

        <section id="faq" className="scroll-mt-8 border-y border-[#eae7ee] bg-white py-16 sm:py-22">
          <div className={`${container} grid gap-7 lg:grid-cols-[0.62fr_1.38fr] lg:gap-12`}>
            <h2 className={heading}>Frequently asked questions</h2>
            <div className="divide-y divide-[#eae7ee] border-y border-[#eae7ee]">
              {questions.map(([question, answer]) => (
                <details className="group" key={question}>
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-semibold leading-6 [&::-webkit-details-marker]:hidden">
                    {question}
                    <ChevronDown size={18} className="shrink-0 text-[#5140bc] group-open:rotate-180" aria-hidden="true" />
                  </summary>
                  <p className="max-w-[65ch] pb-4 leading-7 text-[#555365]">{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className={`${container} py-12 sm:py-16`}>
          <div className="rounded-[1.75rem] bg-[#29234d] px-6 py-11 text-white sm:px-12 sm:py-14">
            <h2 className={`${heading} max-w-[20ch]`}>Give your next customer one link to come back to.</h2>
            <div className="mt-6 flex flex-wrap gap-3">
              <TryButton className="border-[#e4defb] bg-[#e4defb] text-[#29234d] hover:border-white hover:bg-white" />
              <Button asChild variant="outline" className="h-12 rounded-xl border-white/45 px-5 text-sm text-white hover:border-white hover:bg-white/10">
                <Link href={demoSelectionPath}>Try the sample selection <ArrowUpRight size={16} aria-hidden="true" /></Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#eae7ef]">
        <div className={`${container} flex flex-wrap items-center justify-between gap-5 py-7`}>
          <Wordmark />
          <nav aria-label="Footer navigation" className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium text-[#555365]">
            <a href="#how-it-works" className="hover:text-[#4331a2]">How it works</a>
            <a href="#built-for" className="hover:text-[#4331a2]">Showrooms</a>
            <a href="#pricing" className="hover:text-[#4331a2]">Pricing</a>
            <Link href="/login" className="hover:text-[#4331a2]">Sign in</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
