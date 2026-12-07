import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Check, Plus } from "lucide-react";
import { InterfacePreview } from "@/components/marketing/interface-preview";
import { ScrollReveal } from "@/components/marketing/scroll-reveal";
import { ShowroomRail } from "@/components/marketing/showroom-rail";
import { MarketingHeader } from "@/components/marketing/marketing-header";
import { getMarketingAction } from "@/lib/supabase/marketing";
import { getMarketingOrigin } from "@/lib/marketing-url";
import { marketingSans } from "./marketing-font";
import styles from "./marketing.module.css";

const title = "Showroom Sales and Product Selection Software";
const description = "Bring your showroom conversations, product selections, and customer decisions into one considered experience.";
const origin = getMarketingOrigin();
const container = styles.container;
const price = "$59";
const planStatus = "Planned subscription";
const referencePhoto = (index: number) => `https://tryjuice.ai/api/photos/77a87707-b9ee-4df1-9ab0-e15f64696a7d/${index}.jpg`;

export const metadata: Metadata = {
  title: { absolute: `${title} | Vizora` },
  description,
  alternates: origin ? { canonical: `${origin}/` } : undefined,
  openGraph: { title: `${title} | Vizora`, description, type: "website", siteName: "Vizora", url: origin ? `${origin}/` : undefined },
  twitter: { card: "summary_large_image", title: `${title} | Vizora`, description },
};

const questions = [
  ["Does Vizora generate quotations?", "No. Vizora organises the customer’s product choices. Your team handles measurements, pricing, costing, and the quote in its existing tools."],
  ["Can I start without a credit card?", "Yes. You can create your account, add products, and build a selection without entering payment details."],
  ["Can I use Vizora with my existing quoting software?", "Yes, alongside it. Vizora doesn’t replace your quoting software. Your team uses the saved product names, SKUs, finishes, and notes to prepare the quote there."],
  ["Do customers need to create an account?", "No. They can open the link in a browser, compare products, save choices, and add notes without signing up."],
  ["What happens when I share a selection?", "The customer gets one link to review the exact products you discussed. Their saved choices and notes stay with the selection, and your team can review recorded opens and revisits."],
  [`What does the ${price}/month subscription include?`, `The planned subscription is ${price} USD per showroom per month. It includes the product library, comparisons, shareable selections, shared shortlists and notes, and recorded selection activity.`],
  ["Can I upload my existing products and images?", "Yes. Add products individually and upload their photos. You can include the SKU, material, and finish for each product."],
  ["Can customers share a selection with a partner?", "Yes. Anyone with the link can view the selection and contribute to its shared shortlist and product notes."],
  ["Can I use Vizora for more than kitchens and bathrooms?", "Yes. Build selections from the products you sell, including cabinetry, tiles, flooring, and other showroom ranges."],
  ["Can Vizora guarantee more closed projects?", "No. Vizora reduces the work of confirming and recalling product choices. Sales outcomes depend on your products, prices, sales process, and customer decisions."],
] as const;

function StartButton({ href, label, className = "" }: { href: string; label: string; className?: string }) {
  return <a className={`${styles.button} ${styles.buttonBlack} ${className}`} href={href}>{label}<ArrowRight size={15} aria-hidden="true" /></a>;
}

function MarketingFooter({ href, label }: { href: string; label: string }) {
  return (
    <footer className={styles.footer}>
      <div className={container}>
        <div className={styles.footerTop}>
          <div><Link href="#top" className={styles.wordmark}>Vizora</Link><p className={styles.footerDescription}>Bring your showroom conversations, product selections, and customer decisions into one considered experience.</p></div>
          <nav aria-label="Footer"><ul className={styles.footerLinks}>
            <li><a href="#showcase">Platform</a></li><li><a href="#pricing">Pricing</a></li><li><a href="#showrooms">Solutions</a></li><li><a href="#experience">Resources</a></li><li><a href={href}>{label}</a></li>
          </ul></nav>
        </div>
        <p className={styles.copyright}>© {new Date().getFullYear()} Vizora</p>
      </div>
    </footer>
  );
}

export default async function HomePage() {
  const action = await getMarketingAction();
  const photos = [1, 2, 3, 4, 6, 5, 7].map(referencePhoto);
  const journey = [
    ["Present", "Bring your product catalogue and collections into a structured digital showroom.", referencePhoto(8)],
    ["Explore", "Let customers browse products, materials, finishes, and available options.", referencePhoto(9)],
    ["Shortlist", "Capture the exact products and combinations customers want to revisit.", referencePhoto(10)],
    ["Continue", "Keep selections, conversations, and estimates connected beyond the showroom visit.", referencePhoto(11)],
  ];
  const features = [
    ["Product Catalogue", "Organize products, finishes, materials, and options in a clear digital collection."],
    ["Customer Shortlist", "Help customers save the products and combinations they want to consider."],
    ["Session Activity", "See what customers explored, compared, and saved during the experience."],
    ["Estimates & Selections", "Connect customer preferences to the next step in the sales process."],
  ];
  return (
    <div className={`${styles.site} ${marketingSans.variable}`}>
      <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-4 focus:z-50 focus:bg-white focus:p-3">Skip to content</a>
      <main id="main-content" tabIndex={-1}>
        <header className={styles.hero}>
          <div className={styles.heroPhoto} aria-hidden="true"><Image src="/showroom/workshop-interior.webp" alt="" fill priority sizes="(max-width: 800px) 100vw, 62vw" className={styles.coverImage} /></div>
          <div className={styles.heroGlow} aria-hidden="true" />
          <MarketingHeader action={action} home overlay />
          <div className={`${container} ${styles.heroContainer}`}>
            <div className={styles.heroCopy}>
              <h1 className={styles.heroTitle}>{["Every selection", "deserves a better", "way forward."].map((line, index) => <span className={styles.heroLineWrap} key={line}><span className={styles.heroLine} style={{ animationDelay: `${200 + index * 100}ms` }}>{line}</span></span>)}</h1>
              <p className={styles.heroLead}>{description}</p>
              <div className={styles.heroActions}><StartButton href={action.href} label="Book a walkthrough" /><a href="#experience" className={`${styles.button} ${styles.buttonOutline}`}>Explore Vizora <ArrowRight size={15} aria-hidden="true" /></a></div>
            </div>
          </div>
        </header>

        <section id="problem" className={styles.problemSection}>
          <div className={container}>
            <div className={styles.problemHeader}><span className={styles.eyebrow}>The problem</span><h2 className={styles.sectionTitle}>Good decisions shouldn&apos;t get lost between the showroom and home.</h2><p className={styles.problemLead}>Customers explore multiple materials and finishes. Preferences get scattered across conversations, photographs, and notes. Decisions get delayed when other stakeholders need to review options.</p></div>
            <ScrollReveal className={styles.collage} visibleClassName={styles.revealed} ariaLabel="Showroom materials and finish samples">
              {photos.map((src, index) => <div key={src} className={`${styles.collageItem} ${styles[`collage${index + 1}`]}`}><Image src={src} alt={["Wood grain material swatch", "Pale marble slab", "Dark vertical walnut boards", "Pale speckled stone surface sample", "Warm brown textured material surface", "Blush pink architectural material sample", "Pale mottled terrazzo tile"][index]} fill unoptimized sizes="(max-width: 800px) 25vw, 15vw" className={styles.coverImage} /></div>)}
              <div className={styles.collageCard}><span>Customer shortlist</span><strong>3 finishes to revisit</strong><small>Kitchen · saved today</small></div>
            </ScrollReveal>
            <p className={styles.problemCaption}>Vizora helps showrooms turn exploration into confident decisions.</p>
          </div>
        </section>

        <section id="experience" className={styles.journeySection}>
          <div className={container}>
            <div className={styles.sectionHeader}><h2 className={styles.sectionTitle}>From first impression to final selection.</h2><a href="#showcase" className={`${styles.button} ${styles.buttonBlack}`}>See how it works <ArrowRight size={15} aria-hidden="true" /></a></div>
            <div className={styles.journeyGrid}>
              <div className={styles.journeyCopy}><p className={styles.journeyKicker}>The Vizora Experience</p><p className={styles.journeyIntro}>Vizora gives showroom teams a structured way to present products, capture customer preferences, and continue the conversation beyond the visit. Instead of assumptions and lost notes, every selection stays connected to the customer.</p>
                <div className={styles.journeyRows}>{journey.map(([name, body]) => <div key={name} className={styles.journeyRow}><strong>{name}</strong><span>{body}</span></div>)}</div>
              </div>
              <div className={styles.journeyStages}>{journey.map(([name, , src], index) => <figure key={name} className={styles.stageCard}><div className={styles.stageImage}><Image src={src} alt={`${name} showroom experience`} fill unoptimized sizes="(max-width: 800px) 45vw, 180px" className={styles.coverImage} /></div><figcaption><span>0{index + 1}</span>{name}</figcaption></figure>)}</div>
            </div>
          </div>
        </section>

        <section id="showcase" className={styles.showcaseSection}>
          <div className={`${container} ${styles.showcaseGrid}`}>
            <div className={styles.showcaseCopy}><h2 className={styles.sectionTitle}>The details are what move decisions forward.</h2><p className={styles.showcaseLead}>Vizora connects products, configurations, availability, conversations, and selections in one clear workspace. Showroom teams can guide customers with more confidence, while customers can revisit what they liked and move closer to a decision.</p><div className={styles.showcaseCta}><StartButton href={action.href} label="Book a walkthrough" /></div>
              <div className={styles.featureGrid}>{features.map(([name, body]) => <article key={name} className={styles.featureItem}><h3>{name}</h3><p>{body}</p></article>)}</div>
            </div>
            <InterfacePreview />
          </div>
        </section>

        <section id="showrooms" className={styles.showroomSection}>
          <div className={container}><h2 className={styles.sectionTitle}>Designed around the showroom.</h2></div>
          <ShowroomRail />
          <div className={container}><p className={styles.stripCaption}>Built for showroom environments where products, finishes, and customer conversations matter.<span>Suitable for kitchen and modular furniture showrooms, windows and doors, surface and stone suppliers, flooring and wall finishes, interior materials and home improvement businesses.</span></p></div>
        </section>

        <section id="customer-experience" className={styles.customerSection}>
          <div className={`${container} ${styles.customerGrid}`}>
            <div><span className={styles.eyebrow}>The experience</span><h2 className={styles.customerTitle}>A better customer experience.</h2><p className={styles.customerLead}>Customers can revisit what they explored, compare shortlisted options, and continue the conversation with the showroom. This helps reduce uncertainty and creates a clearer path from discovery to selection.</p><a className={`${styles.button} ${styles.buttonStone}`} href="#showcase">Explore Vizora <ArrowRight size={15} aria-hidden="true" /></a><p className={styles.includedLabel}>Included:</p><ul className={styles.checkList}>{["Shortlist continuation after the showroom visit", "Clearer product comparison for customers", "A more confident next step toward selection"].map(item => <li key={item}><Check size={14} aria-hidden="true" />{item}</li>)}</ul></div>
            <ScrollReveal className={styles.customerVisual} visibleClassName={styles.revealed}>
              <div className={styles.customerDesktop} role="img" aria-label="Vizora desktop room selector">
                <Image src={referencePhoto(23)} alt="" fill unoptimized sizes="(max-width: 800px) 90vw, 45vw" className={styles.coverImage} />
                <span className={styles.desktopRoomHeader}>Select a room</span>
                <div className={styles.kitchenCard}><strong>Kitchen</strong><span>Explore kitchen products, finishes, and material options.</span><div><i>128 Products</i><i>24 Finishes</i><i>8 Collections</i><i>In stock</i></div><b>Explore kitchen</b></div>
              </div>
              <div className={styles.flooringMenu} role="group" aria-label="Flooring selection menu">
                <strong>Flooring</strong>
                <div><b>Stone Countertop X9 <span>$ 210.00/m²</span></b><small>Granite · Matte</small><em><i>Details</i><i>Add</i></em></div>
                <div><b>Oak Floor L15021 <span>$ 149.00/m²</span></b><small>Oak · Natural</small><em><i>Details</i><i>Add</i></em></div>
              </div>
              <div className={styles.completeLook} role="group" aria-label="Complete look summary">
                <div className={styles.completeHeader}><strong>Complete look</strong><span>4 Products · $ 4,860.00</span></div>
                <div className={styles.completeGrid}>{[[24,"Cabinet Finish","$ 2,400.00"],[25,"Flooring","$ 1,150.00"],[26,"Countertop","$ 860.00"],[27,"Wall Paint","$ 450.00"]].map(([photo,name,cost])=><div key={name}><Image src={referencePhoto(Number(photo))} alt="" width={72} height={44} unoptimized /><small>{name}</small><b>{cost}</b></div>)}</div>
              </div>
              <div className={styles.customerPhone} role="region" aria-label="Vizora mobile customer shortlist">
                <div className={styles.phoneScreen}>
                  <div className={styles.phoneStatus}><span>9:41</span><i aria-hidden="true"/><span>5G</span></div>
                  <div className={styles.phoneNav}><strong>Vizora</strong><span><Image src={referencePhoto(31)} alt="Dora McKenna" width={20} height={20} unoptimized /> <i>♧</i></span></div>
                  <div className={styles.phoneSearch}>⌕ <span>Search</span></div>
                  <strong className={styles.phoneGreeting}>Good morning, John</strong><p className={styles.phoneSub}>Continue exploring products and materials you saved.</p>
                  <div className={styles.phoneTabs}><b>Countertop</b><span>Recent</span></div>
                  <div className={styles.phoneCards}>{[[32,"Stone Countertop X9","Granite · Matte","$ 210.00/m²"],[33,"Oak Cabinet C20","Oak · Light","$ 320.00/linear"]].map(([photo,name,finish,cost])=><div className={styles.phoneCard} key={name}><Image src={referencePhoto(Number(photo))} alt="" width={36} height={36} unoptimized /><div><b>{name}</b><small>{finish}</small><strong>{cost}</strong></div><span>Add</span></div>)}</div>
                  <strong className={styles.phoneRecentLabel}>Recent</strong>
                  <div className={styles.phoneRecent}>{[[34,"Oak Floor L15021","Floors · Natural","$ 149.00/m²"],[35,"Paint P40","Paint · Matte","$ 42.00/kit"]].map(([photo,name,finish,cost])=><div key={name}><Image src={referencePhoto(Number(photo))} alt="" width={28} height={28} unoptimized /><span><b>{name}</b><small>{finish}</small></span><strong>{cost}</strong></div>)}</div>
                  <i className={styles.phoneHomeBar} aria-hidden="true"/>
                </div>
              </div>
            </ScrollReveal>
          </div>
        </section>

        <section id="pricing" className={styles.pricingSection}>
          <div className={container}><span className={styles.eyebrow}>Pricing</span><h2 className={styles.sectionTitle}>Stop losing customers between the showroom visit and the quote</h2><p className={styles.pricingLead}>Customers see ten finishes, leave, and forget which three they liked. Vizora gives them one link to their shortlist, and tells you when they open it again.</p>
            <div className={styles.pricingCard}><div className={styles.pricePanel}><h3>Showroom plan</h3><p className={styles.price}><strong>{price}</strong><span>per showroom / month</span></p><p className={styles.planStatus}>{planStatus}</p><StartButton href={action.href} label={action.label} />{!action.signedIn && <small>No payment needed to start.</small>}</div><div className={styles.planFeatures}><h3>What you get</h3><dl>{[["Send one link, no signup", "Share the shortlist on WhatsApp. Customers open it on their phone with no app or account."], ["Know when to follow up", "See when a customer reopens their shortlist, so you call while they’re still deciding."], ["Compare three at a time", "Put products or finishes side by side so the customer decides in the showroom, not a week later."], ["Notes stay with the choice", "What you discussed, what they agreed, what’s still open. One place instead of scattered chats."]].map(([name, body]) => <div key={name}><dt><Check size={14} aria-hidden="true" />{name}</dt><dd>{body}</dd></div>)}</dl><p className={styles.planNote}>Also included: a product library with photos, SKUs, materials and finishes. It works alongside the quoting tool you already use, so there&apos;s nothing to switch.</p></div></div>
          </div>
        </section>

        <section id="faq" className={styles.faqSection}><div className={`${container} ${styles.faqGrid}`}><div><span className={styles.eyebrow}>Questions</span><h2 className={styles.sectionTitle}>Frequently asked questions</h2></div><div className={styles.faqList}>{questions.map(([question, answer], index) => <details key={question} open={index === 0}><summary>{question}<Plus size={17} aria-hidden="true" /></summary><p>{answer}</p></details>)}</div></div></section>

        <section className={styles.closingSection}>
          <div className={styles.closingPhoto} aria-hidden="true"><Image src={referencePhoto(29)} alt="" fill unoptimized sizes="100vw" className={styles.coverImage} /></div><div className={styles.closingGlow} aria-hidden="true" />
          <div className={`${container} ${styles.closingInner}`}><div><h2 className={styles.closingTitle}>Make every showroom conversation count.</h2><p className={styles.closingLead}>Give your customers a clearer way to explore, decide, and move forward.</p><StartButton href={action.href} label="Book a walkthrough" /></div></div>
        </section>
      </main>
      <MarketingFooter href={action.href} label={action.label} />
    </div>
  );
}
