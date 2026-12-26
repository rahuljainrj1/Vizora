import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Check, Plus } from "lucide-react";
import { demoSelectionPath } from "@/components/marketing/sample-selection";
import { InterfacePreview } from "@/components/marketing/interface-preview";
import { ScrollReveal } from "@/components/marketing/scroll-reveal";
import { ShowroomRail } from "@/components/marketing/showroom-rail";
import { MarketingHeader } from "@/components/marketing/marketing-header";
import { getMarketingAction } from "@/lib/supabase/marketing";
import { getMarketingOrigin } from "@/lib/marketing-url";
import { marketingSans } from "./marketing-font";
import styles from "./marketing.module.css";

const title = "Customer Shortlists and Estimates for Kitchen Showrooms";
const description = "Your customer likes two finishes but wants to show their partner. Send one Vizora link on WhatsApp so they can compare both at home and tell you which one to quote.";
const origin = getMarketingOrigin();
const container = styles.container;
const price = "$59";
const planStatus = "Planned monthly price. Early users lock in this rate.";
const referencePhoto = (index: number) => `https://tryjuice.ai/api/photos/77a87707-b9ee-4df1-9ab0-e15f64696a7d/${index}.jpg`;

export const metadata: Metadata = {
  title: { absolute: `${title} | Vizora` },
  description,
  alternates: origin ? { canonical: `${origin}/` } : undefined,
  openGraph: { title: `${title} | Vizora`, description, type: "website", siteName: "Vizora", url: origin ? `${origin}/` : undefined },
  twitter: { card: "summary_large_image", title: `${title} | Vizora`, description },
};

const questions = [
  ["Why not just send photos on WhatsApp?", "Keep using WhatsApp. Send one Vizora link so customers can compare the samples, save a favorite and request a price. Your team sees which product they mean, even if two finishes look almost identical."],
  ["Can Vizora generate estimates?", "Yes. Showrooms can generate estimate PDFs using prices they enter for their products. Vizora does not independently calculate supplier pricing or replace your accounting software."],
  ["Can I start without a credit card?", "Yes. You can create your account, add products, and build a selection without entering payment details."],
  ["Can I use Vizora with my existing quoting software?", "Yes, alongside it. Vizora doesn’t replace your quoting software. Your team uses the saved product names, SKUs, finishes, and notes to prepare the quote there."],
  ["Do customers need to create an account?", "No. They can open the link in a browser, compare products, save choices, and add notes without signing up."],
  ["What happens when I share a selection?", "The customer gets one link to review the exact products you discussed. Their saved choices and shared notes stay with the selection."],
  [`When will I be charged ${price} a month?`, `We haven’t announced a billing start date or trial length. The planned rate is ${price} a month, and early users lock in that rate. You can start without a card.`],
  ["Can I upload my existing products and images?", "Yes. Add products with photos, SKUs, materials and finishes, or upload a PDF catalogue and review the products before adding them."],
  ["Can customers share a selection with a partner?", "Yes. Anyone with the link can view the selection and contribute to its shared shortlist and product notes."],
  ["Can I use Vizora for more than kitchens and bathrooms?", "Yes. Build selections from the products you sell, including cabinetry, tiles, flooring, and other showroom ranges."],
  ["How do I know when to follow up?", "Check whether the customer has opened your link, returned to it or saved a product. If they’ve shortlisted two finishes, you can offer to price both."],
] as const;

function StartButton({ href, label, className = "" }: { href: string; label: string; className?: string }) {
  return <a className={`${styles.button} ${styles.buttonBlack} ${className}`} href={href}>{label}<ArrowRight size={15} aria-hidden="true" /></a>;
}

function MarketingFooter({ href, label }: { href: string; label: string }) {
  return (
    <footer className={styles.footer}>
      <div className={container}>
        <div className={styles.footerTop}>
          <div><Link href="#top" className={styles.wordmark}>Vizora</Link><p className={styles.footerDescription}>Help customers choose a finish and request a quote after they leave your showroom.</p></div>
          <nav aria-label="Footer"><ul className={styles.footerLinks}>
            <li><a href="#showcase">Platform</a></li><li><a href="#pricing">Pricing</a></li><li><a href="#showrooms">Solutions</a></li><li><a href={href}>{label}</a></li>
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
    ["Select", "Pull up both cabinet doors while the samples are still on the counter.", referencePhoto(8)],
    ["Share", "Send one WhatsApp link so they can compare the finishes together at home.", referencePhoto(9)],
    ["Shortlist", "They save natural oak and request an estimate for that door.", referencePhoto(10)],
    ["Estimate", "Enter your prices and send a link they can open to accept or request changes.", referencePhoto(11)],
  ];
  const features = [
    ["Find the right sample", "Pull up a finish by name or SKU while the customer is in front of you."],
    ["See what made the cut", "Know which finishes the customer saved and which ones they ruled out."],
    ["Know who needs a reply", "See requests for prices or changes and set a reminder for the next call."],
    ["Quote the right finish", "Build a PDF from the selected products and share it for approval."],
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
              <h1 className={styles.heroTitle}>{["Turn showroom", "visits into confident", "buying decisions."].map((line, index) => <span className={styles.heroLineWrap} key={line}><span className={styles.heroLine} style={{ animationDelay: `${200 + index * 100}ms` }}>{line}</span></span>)}</h1>
              <p className={styles.heroLead}>{description}</p>
              <div className={styles.heroActions}><StartButton href={action.href} label={action.label} /><Link href={demoSelectionPath} className={`${styles.button} ${styles.buttonOutline}`}>Try the demo <ArrowRight size={15} aria-hidden="true" /></Link></div>
              <p className={styles.heroSupport}>No card to start. No customer account needed.</p>
            </div>
          </div>
        </header>

        <section id="problem" className={styles.problemSection}>
          <div className={container}>
            <div className={styles.problemHeader}><span className={styles.eyebrow}>The problem</span><h2 className={styles.sectionTitle}>“Which oak was it again?”</h2><p className={styles.problemLead}>Your customer looks at ten finishes and likes three. That evening, they send back a photo and ask, “How much for this one?” Now your team has to match a photo to a product code before anyone can quote.</p></div>
            <ScrollReveal className={styles.collage} visibleClassName={styles.revealed} ariaLabel="Showroom materials and finish samples">
              {photos.map((src, index) => <div key={src} className={`${styles.collageItem} ${styles[`collage${index + 1}`]}`}><Image src={src} alt={["Wood grain material swatch", "Pale marble slab", "Dark vertical walnut boards", "Pale speckled stone surface sample", "Warm brown textured material surface", "Blush pink architectural material sample", "Pale mottled terrazzo tile"][index]} fill unoptimized sizes="(max-width: 800px) 25vw, 15vw" className={styles.coverImage} /></div>)}
              <div className={styles.collageCard}><span>Customer shortlist</span><strong>3 finishes to revisit</strong><small>Kitchen · saved today</small></div>
            </ScrollReveal>
            <p className={styles.problemCaption}>WhatsApp delivers the link. Vizora shows you which finish they chose, right down to the SKU.</p>
          </div>
        </section>

        <section id="experience" className={styles.journeySection}>
          <div className={container}>
            <div className={styles.sectionHeader}><h2 className={styles.sectionTitle}>From showroom visit to estimate.</h2><a href="#showcase" className={`${styles.button} ${styles.buttonBlack}`}>See how it works <ArrowRight size={15} aria-hidden="true" /></a></div>
            <div className={styles.journeyGrid}>
              <div className={styles.journeyCopy}><p className={styles.journeyKicker}>How it works</p><p className={styles.journeyIntro}>Your customer has narrowed it down to natural oak and satin olive. Their partner couldn’t make it to the showroom.</p>
                <div className={styles.journeyRows}>{journey.map(([name, body]) => <div key={name} className={styles.journeyRow}><strong>{name}</strong><span>{body}</span></div>)}</div>
              </div>
              <div className={styles.journeyStages}>{journey.map(([name, , src], index) => <figure key={name} className={styles.stageCard}><div className={styles.stageImage}><Image src={src} alt={`${name} showroom experience`} fill unoptimized sizes="(max-width: 800px) 45vw, 180px" className={styles.coverImage} /></div><figcaption><span>0{index + 1}</span>{name}</figcaption></figure>)}</div>
            </div>
          </div>
        </section>

        <section id="showcase" className={styles.showcaseSection}>
          <div className={`${container} ${styles.showcaseGrid}`}>
            <div className={styles.showcaseCopy}><h2 className={styles.sectionTitle}>Pick up where the customer left off.</h2><p className={styles.showcaseLead}>“Would it help to see the price difference between oak and olive?” When you know which two finishes made the shortlist, you can offer a useful next step.</p><div className={styles.showcaseCta}><StartButton href={action.href} label={action.label} /></div>
              <ul className={styles.differenceList}><li><Check size={14} aria-hidden="true" />See who came back for another look</li><li><Check size={14} aria-hidden="true" />Check which finishes are still in the running</li><li><Check size={14} aria-hidden="true" />Answer questions about the exact product</li></ul>
              <div className={styles.featureGrid}>{features.map(([name, body]) => <article key={name} className={styles.featureItem}><h3>{name}</h3><p>{body}</p></article>)}</div>
            </div>
            <InterfacePreview />
          </div>
        </section>

        <section id="showrooms" className={styles.showroomSection}>
          <div className={container}><h2 className={styles.sectionTitle}>For showrooms where details matter.</h2></div>
          <ShowroomRail />
          <div className={container}><p className={styles.stripCaption}>The same cabinet in a different finish can mean a different price.<span>Whether you sell kitchens, furniture, doors, windows, stone, tiles or flooring, give customers the details that distinguish one sample from the next.</span></p></div>
        </section>

        <section id="customer-experience" className={styles.customerSection}>
          <div className={`${container} ${styles.customerGrid}`}>
            <div><span className={styles.eyebrow}>For your customers</span><h2 className={styles.customerTitle}>“Let’s look at them together tonight.”</h2><p className={styles.customerLead}>One partner saw the samples. The other can open the same link at home, compare oak and olive side by side and ask you a question about either finish.</p><Link className={`${styles.button} ${styles.buttonStone}`} href={demoSelectionPath}>Try the customer view <ArrowRight size={15} aria-hidden="true" /></Link><p className={styles.includedLabel}>Inside the link</p><ul className={styles.checkList}>{["Side-by-side product comparison", "Exact product names, SKUs, and finishes", "Shared selection notes"].map(item => <li key={item}><Check size={14} aria-hidden="true" />{item}</li>)}</ul></div>
            <ScrollReveal className={styles.customerVisual} visibleClassName={styles.revealed}>
              <div className={styles.customerDesktop} role="region" aria-label="Illustrative side-by-side product comparison">
                <Image src={referencePhoto(23)} alt="" fill unoptimized sizes="(max-width: 800px) 90vw, 45vw" className={styles.coverImage} />
                <span className={styles.desktopRoomHeader}>Compare finishes</span>
                <div className={styles.comparisonCard}><div className={styles.comparisonHeader}><span>Westwood kitchen · sample selection</span><strong>2 products</strong></div><div className={styles.comparisonProducts}>{[["Natural Oak Shaker","CAB-101","White oak","Natural matte",24],["Olive Shaker","CAB-102","Painted MDF","Satin olive",25]].map(([name,sku,material,finish,photo])=><article key={sku}><div className={styles.comparisonSwatch}><Image src={referencePhoto(Number(photo))} alt="" fill unoptimized sizes="220px" className={styles.coverImage} /></div><b>{name}</b><small>{sku}</small><span>Material · {material}</span><span>Finish · {finish}</span></article>)}</div><p>“Can we get a price for the natural oak?”</p></div>
              </div>
              <div className={styles.completeLook} role="group" aria-label="Complete look summary">
                <div className={styles.completeHeader}><strong>Saved selections</strong><span>Sample interface</span></div>
                <div className={styles.completeGrid}>{[[24,"Natural Oak","CAB-101"],[25,"Olive finish","CAB-102"],[26,"Veined stone","TOP-014"],[27,"Light oak","FLR-021"]].map(([photo,name,sku])=><div key={sku}><Image src={referencePhoto(Number(photo))} alt="" width={72} height={44} unoptimized /><small>{name}</small><b>{sku}</b></div>)}</div>
              </div>
              <div className={styles.customerPhone} role="region" aria-label="Vizora mobile customer shortlist">
                <div className={styles.phoneScreen}>
                  <div className={styles.phoneStatus}><span>9:41</span><i aria-hidden="true"/><span>5G</span></div>
                  <div className={styles.phoneNav}><strong>Vizora</strong><span><Image src={referencePhoto(31)} alt="Sample team member" width={20} height={20} unoptimized /> <i>♧</i></span></div>
                  <div className={styles.phoneSearch}>⌕ <span>Search</span></div>
                  <strong className={styles.phoneGreeting}>Your shortlist</strong><p className={styles.phoneSub}>Continue comparing products and finishes you saved.</p>
                  <div className={styles.phoneTabs}><b>Cabinetry</b><span>Recent</span></div>
                  <div className={styles.phoneCards}>{[[32,"CAB-101","Natural Oak Shaker","White oak · Natural matte"],[33,"CAB-102","Olive Shaker","Painted MDF · Satin olive"]].map(([photo,sku,name,finish])=><div className={styles.phoneCard} key={sku}><Image src={referencePhoto(Number(photo))} alt="" width={36} height={36} unoptimized /><div><b>{name}</b><small>{sku} · {finish}</small></div><span>Saved</span></div>)}</div>
                  <strong className={styles.phoneRecentLabel}>Recent</strong>
                  <div className={styles.phoneRecent}>{[[34,"TOP-014","Veined stone","Countertop · Matte"],[35,"FLR-021","Light oak","Flooring · Natural"]].map(([photo,sku,name,finish])=><div key={sku}><Image src={referencePhoto(Number(photo))} alt="" width={28} height={28} unoptimized /><span><b>{name}</b><small>{sku} · {finish}</small></span></div>)}</div>
                  <i className={styles.phoneHomeBar} aria-hidden="true"/>
                </div>
              </div>
            </ScrollReveal>
          </div>
        </section>

        <section id="pricing" className={styles.pricingSection}>
          <div className={container}><span className={styles.eyebrow}>Pricing</span><h2 className={styles.sectionTitle}>Start without a credit card.</h2><p className={styles.pricingLead}>Try Vizora on your next showroom visit. Share a selection, follow up on the shortlist and prepare a quote. We haven’t announced a trial length or billing start date yet.</p>
            <div className={styles.pricingCard}><div className={styles.pricePanel}><h3>Showroom plan</h3><p className={styles.price}><strong>{price}</strong><span>/ month</span></p><p className={styles.planStatus}>{planStatus}</p><StartButton href={action.href} label={action.label} />{!action.signedIn && <small>No payment details needed to start.</small>}</div><div className={styles.planFeatures}><h3>What you get</h3><dl>{[["Share a selection", "Send one link through WhatsApp. Customers can open it in their browser without an account."], ["Compare products", "Review product options side by side, including the exact SKU, material, and finish."], ["Follow up on requests", "See who asked for pricing, schedule a call and record the outcome."], ["Send estimates for approval", "Use your own prices. Customers can review the PDF, accept the estimate or ask for changes."]].map(([name, body]) => <div key={name}><dt><Check size={14} aria-hidden="true" />{name}</dt><dd>{body}</dd></div>)}</dl><p className={styles.planNote}>Vizora works alongside the quoting and accounting tools you already use.</p></div></div>
          </div>
        </section>

        <section id="faq" className={styles.faqSection}><div className={`${container} ${styles.faqGrid}`}><div><span className={styles.eyebrow}>Questions</span><h2 className={styles.sectionTitle}>Frequently asked questions</h2></div><div className={styles.faqList}>{questions.map(([question, answer], index) => <details key={question} open={index === 0}><summary>{question}<Plus size={17} aria-hidden="true" /></summary><p>{answer}</p></details>)}</div></div></section>

        <section className={styles.closingSection}>
          <div className={styles.closingPhoto} aria-hidden="true"><Image src={referencePhoto(29)} alt="" fill unoptimized sizes="100vw" className={styles.coverImage} /></div><div className={styles.closingGlow} aria-hidden="true" />
          <div className={`${container} ${styles.closingInner}`}><div><h2 className={styles.closingTitle}>Which two finishes did they like?</h2><p className={styles.closingLead}>Send both in one link today. Let your customer tell you which one to quote.</p><StartButton href={action.href} label={action.label} /></div></div>
        </section>
      </main>
      <MarketingFooter href={action.href} label={action.label} />
    </div>
  );
}
