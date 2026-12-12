/* eslint-disable @next/next/no-img-element */

import { Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import type { Category, SharedProduct, SessionBundle } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { ShareButton } from "./share-button";
import { SessionTracker } from "./session-tracker";
import { SessionActivityDisclosure } from "./activity-disclosure";

export function ReadonlyCatalog({ bundle }: { bundle: SessionBundle }) {
  const { vendor, catalog, categories, products, session } = bundle;
  const grouped = groupProducts(categories, products);
  const description = getCatalogDescription(catalog.options);
  const layoutByProduct = getLayoutByProduct(catalog.options);
  const heroImage =
    products[0]?.images.find((image) => image.is_primary) ?? products[0]?.images[0];
  const phoneDigits = vendor.phone?.replace(/\D/g, "");

  return (
    <main className="customer-selection vizora-density-comfortable min-h-svh bg-canvas pb-[calc(var(--vizora-space-16)+var(--vizora-safe-bottom))] text-ink [--vizora-page-limit:var(--vizora-selection-max)]">
      <SessionTracker sessionId={session.id} />
      <section className="border-b border-hairline bg-surface-soft">
        {heroImage ? (
          <img
            decoding="async"
            src={heroImage.public_url}
            alt={heroImage.alt_text ?? catalog.title}
            className="mx-auto aspect-[4/5] w-full max-w-(--vizora-selection-max) object-cover min-[481px]:aspect-[16/10]"
          />
        ) : null}
        <div className="vizora-page py-(--vizora-page-top)">
          <div className="flex items-start justify-between gap-4">
            {vendor.logo_url ? (
              <img
                src={vendor.logo_url}
                alt={`${vendor.business_name} logo`}
                className="h-14 w-14 object-contain"
              />
            ) : (
              <div className="grid h-12 w-12 place-items-center border border-ink text-h4 font-bold">
                V
              </div>
            )}
            <div className="vizora-stripe mt-1 h-1 w-32" />
          </div>
          <div className="mt-(--vizora-section-gap)">
            <p className="uppercase-label mb-1 text-body">{vendor.business_name}</p>
            <h1 className="break-words text-h1 font-bold uppercase">
              {catalog.cover_title ?? catalog.title}
            </h1>
            <p className="mt-3 max-w-md text-reading leading-7 text-body">
              {description}
            </p>
          </div>
        </div>
      </section>

      <SessionActivityDisclosure showroom={vendor.business_name} />

      <section className="vizora-page vizora-page-flow">
        {grouped.map((group) => (
          <div key={group.name} className="grid gap-(--vizora-grid-gap)">
            <div>
              <p className="uppercase-label text-muted">Category</p>
              <h2 className="mt-2 text-h1 font-bold uppercase">{group.name}</h2>
            </div>
            {group.products.map((product, index) => (
              <ProductArticle
                key={product.id}
                product={product}
                layout={layoutByProduct[product.id] ?? (index === 0 ? "hero" : "image")}
              />
            ))}
          </div>
        ))}
      </section>

      <section className="border-y border-hairline bg-surface-soft">
        <div className="vizora-page py-(--vizora-page-top)">
          <p className="uppercase-label text-muted">Contact</p>
          <h2 className="mt-2 text-h1 font-bold uppercase">{vendor.business_name}</h2>
          <div className="mt-5 grid gap-3 text-body">
            {vendor.phone ? (
              <a href={`tel:${vendor.phone}`} className="flex items-center gap-3">
                <Phone className="h-4 w-4 text-ink" />
                {vendor.phone}
              </a>
            ) : null}
            {vendor.email ? (
              <a href={`mailto:${vendor.email}`} className="flex items-center gap-3">
                <Mail className="h-4 w-4 text-ink" />
                {vendor.email}
              </a>
            ) : null}
            {vendor.address ? (
              <p className="flex items-start gap-3">
                <MapPin className="mt-1 h-4 w-4 shrink-0 text-ink" />
                {vendor.address}
              </p>
            ) : null}
          </div>
        </div>
      </section>

      <div className="vizora-action-bar fixed inset-x-0 px-0 border-t border-hairline bg-canvas/95 backdrop-blur">
        <div className="vizora-page grid grid-cols-2 gap-3">
          {phoneDigits ? (
            <a
              href={`https://wa.me/${phoneDigits}`}
              className="inline-flex h-12 items-center justify-center gap-2 border border-ink bg-ink px-4 text-detail font-bold uppercase tracking-[1.5px] text-on-primary"
            >
              <MessageCircle className="h-4 w-4" />
              WhatsApp
            </a>
          ) : (
            <a
              href={vendor.email ? `mailto:${vendor.email}` : "#"}
              className="inline-flex h-12 items-center justify-center gap-2 border border-ink bg-ink px-4 text-detail font-bold uppercase tracking-[1.5px] text-on-primary"
            >
              <Mail className="h-4 w-4" />
              Contact
            </a>
          )}
          <ShareButton />
        </div>
      </div>
    </main>
  );
}

function getCatalogDescription(options: unknown) {
  if (options && typeof options === "object" && !Array.isArray(options)) {
    const value = (options as Record<string, unknown>).description;
    if (typeof value === "string" && value.trim()) return value;
  }

  return "A curated fabrication and interiors selection prepared for mobile viewing, showroom sharing, and quick vendor follow-up.";
}

type ProductLayout = "hero" | "image" | "compact" | "detail";

function ProductArticle({
  product,
  layout,
}: {
  product: SharedProduct;
  layout: ProductLayout;
}) {
  const image = product.images.find((item) => item.is_primary) ?? product.images[0];

  if (layout === "compact") {
    return (
      <article className="grid grid-cols-[6rem_minmax(0,1fr)] gap-4 border-b border-hairline pb-6 last:border-b-0">
        {image ? (
          <img loading="lazy" decoding="async"
            src={image.public_url}
            alt={image.alt_text ?? product.name}
            className="h-28 w-24 object-cover"
          />
        ) : (
          <div className="h-28 w-24 bg-surface-card" />
        )}
        <ProductInfo product={product} compact />
      </article>
    );
  }

  if (layout === "detail") {
    return (
      <article className="border-b border-hairline pb-8 last:border-b-0">
        <ProductInfo product={product} />
        <div className="mt-4 grid grid-cols-2 gap-3 border-y border-hairline py-4">
          <Spec label="Material" value={product.material_type} />
          <Spec label="Finish" value={product.finish_color} />
        </div>
        {image ? (
          <img loading="lazy" decoding="async"
            src={image.public_url}
            alt={image.alt_text ?? product.name}
            className="mt-5 aspect-[16/10] w-full object-cover"
          />
        ) : null}
      </article>
    );
  }

  return (
    <article className="border-b border-hairline pb-8 last:border-b-0">
      {image ? (
        <img loading="lazy" decoding="async"
          src={image.public_url}
          alt={image.alt_text ?? product.name}
          className={layout === "hero" ? "aspect-[16/10] w-full object-cover" : "photo-ratio w-full object-cover"}
        />
      ) : null}
      <div className="pt-4">
        <ProductInfo product={product} hero={layout === "hero"} />
        <div className="mt-4 grid grid-cols-2 gap-3 border-y border-hairline py-4">
          <Spec label="Material" value={product.material_type} />
          <Spec label="Finish" value={product.finish_color} />
        </div>
      </div>
    </article>
  );
}

function ProductInfo({
  product,
  compact = false,
  hero = false,
}: {
  product: SharedProduct;
  compact?: boolean;
  hero?: boolean;
}) {
  return (
    <div>
      <p className="uppercase-label text-muted">{product.sku}</p>
      <h3
        className={`mt-2 font-bold leading-tight ${
          hero ? "text-h1" : compact ? "text-h3" : "text-h2"
        }`}
      >
        {product.name}
      </h3>
      {product.description && !compact ? (
        <p className="mt-3 text-reading leading-7 text-body">{product.description}</p>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        {product.tags.map((tag) => (
          <Badge key={tag} variant="outline">
            {tag}
          </Badge>
        ))}
      </div>
    </div>
  );
}

function getLayoutByProduct(options: unknown): Record<string, ProductLayout> {
  if (options && typeof options === "object" && !Array.isArray(options)) {
    const value = (options as Record<string, unknown>).layoutByProduct;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      return Object.fromEntries(
        Object.entries(value).filter(
          (entry): entry is [string, ProductLayout] =>
            typeof entry[1] === "string" &&
            ["hero", "image", "compact", "detail"].includes(entry[1]),
        ),
      );
    }
  }

  return {};
}

function Spec({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <p className="uppercase-label text-muted">{label}</p>
      <p className="mt-1 text-detail text-body-strong">{value || "On request"}</p>
    </div>
  );
}

function groupProducts(categories: Pick<Category, "id" | "name">[], products: SharedProduct[]) {
  const categoryById = new Map(categories.map((category) => [category.id, category]));
  const groups = new Map<string, { name: string; products: SharedProduct[] }>();

  for (const product of products) {
    const name =
      (product.category_id && categoryById.get(product.category_id)?.name) ||
      "Uncategorized";
    groups.set(name, {
      name,
      products: [...(groups.get(name)?.products ?? []), product],
    });
  }

  return Array.from(groups.values());
}
