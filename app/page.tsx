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
const description = "Send a shortlist on WhatsApp. When customers confirm a finish, your team sees the exact cabinet door, colour and SKU to put on the quote.";
const origin = getMarketingOrigin();
const container = styles.container;
const price = "$59";
const planStatus = "Early users lock in this rate in USD.";
const referencePhoto = (index: number) => `https://tryjuice.ai/api/photos/77a87707-b9ee-4df1-9ab0-e15f64696a7d/${index}.jpg`;

export const metadata: Metadata = {
  title: { absolute: `${title} | Vizora` },
  description,
  alternates: origin ? { canonical: `${origin}/` } : undefined,
  openGraph: { title: `${title} | Vizora`, description, type: "website", siteName: "Vizora", url: origin ? `${origin}/` : undefined },
  twitter: { card: "summary_large_image", title: `${title} | Vizora`, description },
};

const questions = [
  ["Why not just send photos on WhatsApp?", "A customer can reply “the lighter one” to a photo. With a Vizora link, they can confirm Natural Oak Shaker and your team sees CAB-101 beside it."],
  ["Do customers need an account?", "No. Anyone with the link can compare finishes, update the shared shortlist and leave notes in a browser."],
  ["Can I use my existing catalogue?", "Yes. Upload a PDF and review the products before adding them, or enter individual samples with photos and SKUs."],
  ["Does confirming a finish place an order?", "No. It tells your team which product the customer wants. Pricing and approval come next."],
  ["Who sets the prices?", "You do. Enter your prices to generate a PDF estimate, or use the confirmed SKUs in your quoting software. Vizora doesn’t calculate supplier prices or replace your accounting system."],
  [`When would I pay ${price} a month?`, `Vizora is free to use today. We haven’t set a billing start date. Early users keep the ${price} monthly rate when billing begins.`],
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
    ["Select", "Add Natural Oak Shaker and Olive Shaker to the kitchen project.", referencePhoto(8)],
    ["Share", "Send one WhatsApp link so both partners can compare the doors at home.", referencePhoto(9)],
    ["Confirm", "They confirm Natural Oak Shaker, SKU CAB-101.", referencePhoto(10)],
    ["Estimate", "Enter your price for CAB-101 and send the estimate for approval.", referencePhoto(11)],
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
              <h1 className={styles.heroTitle}>{["They saw ten", "finishes. Quote the", "three they chose."].map((line, index) => <span className={styles.heroLineWrap} key={line}><span className={styles.heroLine} style={{ animationDelay: `${200 + index * 100}ms` }}>{line}</span></span>)}</h1>
              <p className={styles.heroLead}>{description}</p>
              <div className={styles.heroActions}><StartButton href={action.href} label={action.label} /><Link href={demoSelectionPath} className={`${styles.button} ${styles.buttonOutline}`}>Try the demo <ArrowRight size={15} aria-hidden="true" /></Link></div>
              <p className={styles.heroSupport}>No card to start. No app or account for customers.</p>
            </div>
          </div>
        </header>

        <section id="problem" className={styles.problemSection}>
          <div className={container}>
            <div className={styles.problemHeader}><span className={styles.eyebrow}>The problem</span><h2 className={styles.sectionTitle}>“Which oak was it again?”</h2><p className={styles.problemLead}>“How much for this one?” The photo shows two nearly identical oak doors. The salesperson who helped is off today. Now your team has to call the customer back or risk quoting the wrong SKU.</p></div>
            <ScrollReveal className={styles.collage} visibleClassName={styles.revealed} ariaLabel="Showroom materials and finish samples">
              {photos.map((src, index) => <div key={src} className={`${styles.collageItem} ${styles[`collage${index + 1}`]}`}><Image src={src} alt={["Wood grain material swatch", "Pale marble slab", "Dark vertical walnut boards", "Pale speckled stone surface sample", "Warm brown textured material surface", "Blush pink architectural material sample", "Pale mottled terrazzo tile"][index]} fill unoptimized sizes="(max-width: 800px) 25vw, 15vw" className={styles.coverImage} /></div>)}
              <div className={styles.collageCard}><span>Customer shortlist</span><strong>3 finishes to revisit</strong><small>Kitchen · saved today</small></div>
            </ScrollReveal>
            <p className={styles.problemCaption}>WhatsApp delivers the link. Vizora preserves the decisions.</p>
          </div>
        </section>

        <section id="experience" className={styles.journeySection}>
          <div className={container}>
            <div className={styles.sectionHeader}><h2 className={styles.sectionTitle}>What goes on the quote?</h2><a href="#showcase" className={`${styles.button} ${styles.buttonBlack}`}>See how it works <ArrowRight size={15} aria-hidden="true" /></a></div>
            <div className={styles.journeyGrid}>
              <div className={styles.journeyCopy}><p className={styles.journeyKicker}>How it works</p><p className={styles.journeyIntro}>Take the Westwood kitchen example. Two doors make the shortlist. Only one goes on the estimate.</p>
                <div className={styles.journeyRows}>{journey.map(([name, body]) => <div key={name} className={styles.journeyRow}><strong>{name}</strong><span>{body}</span></div>)}</div>
              </div>
              <div className={styles.journeyStages}>{journey.map(([name, , src], index) => <figure key={name} className={styles.stageCard}><div className={styles.stageImage}><Image src={src} alt={`${name} showroom experience`} fill unoptimized sizes="(max-width: 800px) 45vw, 180px" className={styles.coverImage} /></div><figcaption><span>0{index + 1}</span>{name}</figcaption></figure>)}</div>
            </div>
          </div>
        </section>

        <section id="showcase" className={styles.showcaseSection}>
          <div className={`${container} ${styles.showcaseGrid}`}>
            <div className={styles.showcaseCopy}><h2 className={styles.sectionTitle}>Your next call starts with their shortlist.</h2><p className={styles.showcaseLead}>“Would you like a price for each?” That’s a useful question when both doors are still in the running. If they’ve confirmed oak, go straight to the estimate.</p><div className={styles.showcaseCta}><StartButton href={action.href} label={action.label} /></div>
              <ul className={styles.differenceList}><li><Check size={14} aria-hidden="true" />See who came back for another look</li><li><Check size={14} aria-hidden="true" />Check which finishes are still in the running</li><li><Check size={14} aria-hidden="true" />Answer questions about the exact product</li></ul>
              <div className={styles.featureGrid}>{features.map(([name, body]) => <article key={name} className={styles.featureItem}><h3>{name}</h3><p>{body}</p></article>)}</div>
            </div>
            <InterfacePreview />
          </div>
        </section>

        <section id="showrooms" className={styles.showroomSection}>
          <div className={container}><h2 className={styles.sectionTitle}>Same design. Different finish. Different price.</h2></div>
          <ShowroomRail />
          <div className={container}><p className={styles.stripCaption}>A photo can make two samples look identical.<span>From cabinet doors to floor tiles, keep each sample tied to the product code your team quotes.</span></p></div>
        </section>

        <section id="customer-experience" className={styles.customerSection}>
          <div className={`${container} ${styles.customerGrid}`}>
            <div><span className={styles.eyebrow}>For your customers</span><h2 className={styles.customerTitle}>“Let’s look at them together tonight.”</h2><p className={styles.customerLead}>Try the Westwood kitchen demo. Compare the doors and confirm your favourite. You’ll see the exact finish and SKU beside your choice.</p><Link className={`${styles.button} ${styles.buttonStone}`} href={demoSelectionPath}>Try the customer view <ArrowRight size={15} aria-hidden="true" /></Link><p className={styles.includedLabel}>Inside the link</p><ul className={styles.checkList}>{["Side-by-side product comparison", "Exact product names, SKUs, and finishes", "Shared selection notes"].map(item => <li key={item}><Check size={14} aria-hidden="true" />{item}</li>)}</ul></div>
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
          <div className={container}><span className={styles.eyebrow}>Pricing</span><h2 className={styles.sectionTitle}>Start free with your next customer.</h2><p className={styles.pricingLead}>Try the full process, from choosing samples to sending an estimate. No billing start date has been set.</p>
            <div className={styles.pricingCard}><div className={styles.pricePanel}><h3>Planned showroom rate</h3><p className={styles.price}><strong>{price}</strong><span>/ month</span></p><p className={styles.planStatus}>{planStatus}</p><StartButton href={action.href} label={action.label} />{!action.signedIn && <small>No payment details needed to start.</small>}</div><div className={styles.planFeatures}><h3>What you get</h3><dl>{[["Share a selection", "Send a browser link on WhatsApp."], ["Compare products", "Check materials, finishes and SKUs side by side."], ["Follow up on requests", "See who asked for pricing, schedule a call and record the outcome."], ["Send estimates for approval", "Customers can accept your estimate or ask for changes."]].map(([name, body]) => <div key={name}><dt><Check size={14} aria-hidden="true" />{name}</dt><dd>{body}</dd></div>)}</dl><p className={styles.planNote}>Vizora works alongside the quoting and accounting tools you already use.</p></div></div>
          </div>
        </section>

        <section id="faq" className={styles.faqSection}><div className={`${container} ${styles.faqGrid}`}><div><span className={styles.eyebrow}>Questions</span><h2 className={styles.sectionTitle}>Frequently asked questions</h2></div><div className={styles.faqList}>{questions.map(([question, answer], index) => <details key={question} open={index === 0}><summary>{question}<Plus size={17} aria-hidden="true" /></summary><p>{answer}</p></details>)}</div></div></section>

        <section className={styles.closingSection}>
          <div className={styles.closingPhoto} aria-hidden="true"><Image src={referencePhoto(29)} alt="" fill unoptimized sizes="100vw" className={styles.coverImage} /></div><div className={styles.closingGlow} aria-hidden="true" />
          <div className={`${container} ${styles.closingInner}`}><div><h2 className={styles.closingTitle}>What would you quote tomorrow?</h2><p className={styles.closingLead}>Build your first shortlist while the samples are still on the counter.</p><StartButton href={action.href} label={action.label} /></div></div>
        </section>
      </main>
      <MarketingFooter href={action.href} label={action.label} />
    </div>
  );
}
