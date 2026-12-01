import Image from "next/image";
import { ArrowUpRight, Check, CheckCircle2, Layers3, ShieldCheck } from "lucide-react";
import styles from "./product-showcase.module.css";

export type ShowcaseProduct = {
  name: string;
  detail: string;
  image: string;
};

export type ProductShowcaseProps = {
  brandLabel?: string;
  badgeLabel?: string;
  eyebrow?: string;
  title?: string;
  accent?: string;
  description?: string;
  features?: string[];
  selectionTitle?: string;
  selectionLabel?: string;
  selectionFooter?: string;
  products?: ShowcaseProduct[];
  footerCategories?: string;
  footerNote?: string;
  mediaLabel?: string;
  className?: string;
};

export const defaultShowcaseProducts: ShowcaseProduct[] = [
  { name: "Oak cabinetry", detail: "Natural oak · Matte finish", image: "/showroom/oak.webp" },
  { name: "Limestone worktop", detail: "Honed limestone · 30 mm", image: "/showroom/kitchen.webp" },
  { name: "Brushed brass handles", detail: "Warm brass · 160 mm", image: "/showroom/cabinetry.webp" },
];

function ProductPreviewUI({
  title,
  label,
  footer,
  products,
}: {
  title: string;
  label: string;
  footer: string;
  products: ShowcaseProduct[];
}) {
  return (
    <div className={styles.previewCard} role="group" aria-label="Example of a shared product selection">
      <div className={styles.previewHeader}>
        <div>
          <span className={styles.previewEyebrow}>{label}</span>
          <p className={styles.previewTitle}>{title}</p>
        </div>
        <span className={styles.previewCount}>
          {products.length} {products.length === 1 ? "option" : "options"}
        </span>
      </div>
      <div className={styles.previewProducts}>
        {products.map((product) => (
          <div className={styles.previewProduct} key={product.name}>
            <div className={styles.previewImage}>
              <Image src={product.image} alt="" width={44} height={44} sizes="44px" unoptimized />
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
        <span>{footer}</span>
        <ArrowUpRight className={styles.previewArrow} size={14} aria-hidden="true" />
      </div>
    </div>
  );
}

/**
 * Self-contained showcase panel. It renders only the panel itself, with no
 * page-level column wrapper, so each page decides its own layout and landmark
 * (e.g. wrap in <aside> on the login page, <section> on marketing pages).
 */
export function ProductPreview({
  brandLabel = "Vizora workspace",
  badgeLabel = "Built for showrooms",
  eyebrow = "FROM SHOWROOM VISIT TO SHORTLIST",
  title = "A clearer path to the ",
  accent = "quote.",
  description = "Compare products side by side, capture what your customer loves, and carry every detail into your next quote.",
  features = ["Side-by-side comparison", "Shareable shortlists", "Customer notes"],
  selectionTitle = "Modern kitchen refresh",
  selectionLabel = "Shared selection",
  selectionFooter = "Choices confirmed and ready to quote",
  products = defaultShowcaseProducts,
  footerCategories = "Kitchens · Bathrooms · Cabinetry · Tile & flooring",
  footerNote = "No customer account needed",
  mediaLabel = "Sunlit kitchen showroom with oak cabinets and a limestone island",
  className,
}: ProductShowcaseProps) {
  return (
    <div className={[styles.showcase, className].filter(Boolean).join(" ")}>
      <div className={styles.showcaseMedia} role="img" aria-label={mediaLabel} />
      <div className={styles.showcaseOverlay} aria-hidden="true" />

      <div className={styles.showcaseTop}>
        <span className={styles.showcaseBrand}>
          <Layers3 size={15} aria-hidden="true" />
          {brandLabel}
        </span>
        <span className={styles.showcaseBadge}>
          <span className={styles.liveDot} aria-hidden="true" />
          {badgeLabel}
        </span>
      </div>

      <div className={styles.showcaseContent}>
        <div>
          <p className={styles.showcaseEyebrow}>{eyebrow}</p>
          <h2 className={styles.showcaseTitle}>
            {title}
            <span className={styles.showcaseAccent}>{accent}</span>
          </h2>
          <p className={styles.showcaseDescription}>{description}</p>
          <ul className={styles.featureList}>
            {features.map((feature) => (
              <li key={feature}>
                <Check size={12} aria-hidden="true" /> {feature}
              </li>
            ))}
          </ul>
        </div>
        <ProductPreviewUI title={selectionTitle} label={selectionLabel} footer={selectionFooter} products={products} />
      </div>

      <div className={styles.showcaseFooter}>
        <span>{footerCategories}</span>
        <span className={styles.showcaseFooterNote}>
          <ShieldCheck size={13} aria-hidden="true" />
          {footerNote}
        </span>
      </div>
    </div>
  );
}