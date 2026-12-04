"use client";

/* eslint-disable jsx-a11y/alt-text */

import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { Category, ProductImage, ProductWithImages, Vendor } from "@/lib/types";

type ProductLayout = "hero" | "image" | "compact" | "detail";
type Fact = { label: string; value: string | null | undefined };

const PAGE_SIZE: [number, number] = [648, 864];
const PAPER = "#f8f6f0";
const INK = "#202720";
const MUTED = "#4f5a4f";
const ACCENT = "#755232";
const LINE = "#cac5b7";
const FRAME = "#ede9df";

const styles = StyleSheet.create({
  page: { height: PAGE_SIZE[1], paddingHorizontal: 42, paddingVertical: 33, backgroundColor: PAPER, color: INK, fontFamily: "Helvetica" },
  masthead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 20, minHeight: 32, paddingBottom: 11, borderBottom: `1pt solid ${LINE}` },
  brand: { flexDirection: "row", alignItems: "center", flex: 1, gap: 9 },
  logo: { width: 28, height: 28, objectFit: "contain" },
  brandName: { flex: 1, fontSize: 11, fontWeight: 700, lineHeight: 1.25, maxLines: 2, textOverflow: "ellipsis" },
  section: { maxWidth: "42%", textAlign: "right", fontSize: 9, color: MUTED, lineHeight: 1.25, maxLines: 2, textOverflow: "ellipsis" },
  eyebrow: { fontSize: 9, fontWeight: 700, color: ACCENT, letterSpacing: 1.25, lineHeight: 1.2 },
  coverIntro: { paddingTop: 30, paddingBottom: 23 },
  coverTitle: { fontFamily: "Times-Roman", marginTop: 8, fontSize: 58, lineHeight: 0.98, maxLines: 3, textOverflow: "ellipsis" },
  coverDescription: { marginTop: 13, maxWidth: 420, fontSize: 12, color: MUTED, lineHeight: 1.45, maxLines: 4, textOverflow: "ellipsis" },
  coverImage: { position: "relative", flexGrow: 1, minHeight: 220, overflow: "hidden", backgroundColor: FRAME },
  coverImageFill: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  coverWithoutImage: { justifyContent: "center", flexGrow: 1, paddingBottom: 42 },
  contact: { marginTop: 18, flexDirection: "row", gap: 15, borderTop: `1pt solid ${LINE}`, paddingTop: 10 },
  contactItem: { flex: 1 },
  factLabel: { fontSize: 8, color: MUTED, fontWeight: 700, letterSpacing: 0.65, textTransform: "uppercase" },
  contactValue: { marginTop: 4, fontSize: 10, lineHeight: 1.25, maxLines: 3, textOverflow: "ellipsis" },
  body: { paddingTop: 17 },
  identity: { marginBottom: 13 },
  identityAfterImage: { marginTop: 16, marginBottom: 9 },
  productTitle: { marginTop: 5, fontFamily: "Times-Roman", fontSize: 38, lineHeight: 1, maxLines: 2, textOverflow: "ellipsis" },
  notes: { marginTop: 8, fontSize: 11, lineHeight: 1.42, maxLines: 3, textOverflow: "ellipsis", color: MUTED },
  detailedNotes: { maxLines: 5 },
  image: { width: "100%", height: "100%", objectFit: "contain" },
  coverCrop: { objectFit: "cover" },
  productImage: { height: 335, overflow: "hidden", backgroundColor: FRAME },
  heroImage: { height: 380 },
  heroWithOptions: { height: 357 },
  heroWithLongCopy: { height: 305 },
  split: { flexDirection: "row", gap: 20, alignItems: "flex-start" },
  splitImage: { width: "52%", height: 295, overflow: "hidden", backgroundColor: FRAME },
  splitDetails: { flex: 1 },
  facts: { flexDirection: "row", flexWrap: "wrap", gap: 10, borderTop: `1pt solid ${LINE}`, paddingTop: 10, marginTop: 10 },
  fact: { width: "31%" },
  splitFact: { width: "100%" },
  factValue: { fontSize: 10, marginTop: 3, lineHeight: 1.28, maxLines: 2, textOverflow: "ellipsis" },
  options: { marginTop: 15, paddingTop: 10, borderTop: `1pt solid ${LINE}` },
  optionsHeader: { flexDirection: "row", justifyContent: "space-between", gap: 10, marginBottom: 8 },
  optionsHeading: { fontSize: 10, fontWeight: 700 },
  optionsCount: { fontSize: 8, color: MUTED },
  optionRow: { flexDirection: "row", gap: 8 },
  option: { flex: 1, maxWidth: 182 },
  optionImage: { width: "100%", height: 52, objectFit: "contain", backgroundColor: FRAME, marginBottom: 5 },
  optionLabel: { fontSize: 9, fontWeight: 700, lineHeight: 1.2, maxLines: 2, textOverflow: "ellipsis" },
  optionDetail: { marginTop: 2, fontSize: 8, color: MUTED, lineHeight: 1.2, maxLines: 2, textOverflow: "ellipsis" },
  folio: { paddingTop: 8, borderTop: `1pt solid ${LINE}`, flexDirection: "row", gap: 12 },
  folioTitle: { flex: 1, fontSize: 9, color: MUTED, maxLines: 1, textOverflow: "ellipsis" },
  pageNumber: { fontSize: 9, color: MUTED },
  spacer: { flexGrow: 1, minHeight: 16 },
});

export function CatalogPdfDocument({
  vendor, categories, products, title, coverTitle, description, layoutByProduct,
}: {
  vendor: Vendor;
  categories: Category[];
  products: ProductWithImages[];
  title: string;
  coverTitle: string;
  description?: string;
  layoutByProduct?: Record<string, ProductLayout>;
}) {
  const grouped = groupProducts(categories, products);
  const name = coverTitle || title;
  const coverImage = products.filter(product => product.featured).map(getPrimaryImage).find(Boolean)
    ?? products.map(getPrimaryImage).find(Boolean);
  const contact = [
    { label: "Contact", value: vendor.contact_name },
    { label: "Phone", value: vendor.phone },
    { label: "Email", value: vendor.email },
    { label: vendor.website ? "Website" : "Address", value: vendor.website || vendor.address },
  ].filter(item => item.value);

  return (
    <Document title={title} author={vendor.business_name}>
      <Page size={PAGE_SIZE} style={styles.page}>
        <Masthead vendor={vendor} label="Showroom catalogue" />
        <View style={coverImage ? styles.coverIntro : [styles.coverIntro, styles.coverWithoutImage]}>
          {products.length > 0 && <Text style={styles.eyebrow}>{products.length} {products.length === 1 ? "PRODUCT" : "PRODUCTS"}</Text>}
          <Text style={[styles.coverTitle, { fontSize: name.length > 105 ? 42 : name.length > 72 ? 48 : 58 }]} hyphenationCallback={wholeWord}>{name}</Text>
          {description?.trim() && <Text style={styles.coverDescription}>{description.trim()}</Text>}
        </View>
        {coverImage && <View style={styles.coverImage}>
          <View style={styles.coverImageFill}><Image src={coverImage.public_url} style={imageStyle(coverImage, true)} /></View>
        </View>}
        {contact.length > 0 && <View style={styles.contact}>
          {contact.map(({ label, value }) => <View key={label} style={styles.contactItem}>
            <Text style={styles.factLabel}>{label}</Text>
            <Text style={styles.contactValue}>{value}</Text>
          </View>)}
        </View>}
      </Page>
      {grouped.flatMap(({ name: categoryName, products: group }) => group.map(product => (
        <ProductPage key={product.id} product={product} vendor={vendor} categoryName={categoryName}
          catalogueTitle={name} layout={layoutByProduct?.[product.id] ?? "image"} />
      )))}
    </Document>
  );
}

function Masthead({ vendor, label }: { vendor: Vendor; label?: string }) {
  return <View style={styles.masthead}>
    <View style={styles.brand}>
      {vendor.logo_url && <Image src={vendor.logo_url} style={styles.logo} />}
      <Text style={styles.brandName}>{vendor.business_name}</Text>
    </View>
    {label && <Text style={styles.section}>{label}</Text>}
  </View>;
}

function imageStyle(image: ProductImage, crop = false) {
  // Page fallbacks and other technical assets need to retain their edges.
  return crop && image.asset_metadata?.origin !== "source_page_fallback"
    ? [styles.image, styles.coverCrop] : styles.image;
}

function ProductPage({ product, vendor, categoryName, catalogueTitle, layout }: {
  product: ProductWithImages;
  vendor: Vendor;
  categoryName?: string;
  catalogueTitle: string;
  layout: ProductLayout;
}) {
  const primary = getPrimaryImage(product);
  const split = !!primary && (layout === "compact" || layout === "detail");
  const hero = !!primary && layout === "hero";
  const optionLimit = layout === "compact" ? 3 : 6;
  const options = product.options.length
    ? product.options.map(option => ({
        id: option.id, label: option.label, detail: [option.sku, option.finish_color].filter(Boolean).join(" / "),
        image: product.images.find(image => image.id === option.image_id && image.public_url),
      }))
    : product.images.filter(image => image.id !== primary?.id && image.public_url).map((image, index) => ({
        id: image.id, label: image.alt_text || `View ${index + 2}`, detail: "", image,
      }));
  const attributes = product.catalogue_attributes;
  const dimensions = attributes && typeof attributes === "object" && !Array.isArray(attributes)
    && typeof attributes.dimensions === "string" ? attributes.dimensions : null;
  const facts: Fact[] = [
    { label: "Material", value: product.material_type },
    { label: "Finish", value: product.finish_color },
    { label: "Dimensions", value: dimensions },
  ].filter(fact => fact.value?.trim());
  const heroSize = options.length
    ? (product.name.length > 66 || (product.description?.length ?? 0) > 220 ? styles.heroWithLongCopy : styles.heroWithOptions)
    : styles.heroImage;
  const identity = <View style={hero ? [styles.identity, styles.identityAfterImage] : styles.identity}>
    {product.sku && <Text style={styles.eyebrow}>{product.sku}</Text>}
    <Text style={[styles.productTitle, { fontSize: product.name.length > 74 ? 29 : 38 }]} hyphenationCallback={wholeWord}>{product.name}</Text>
  </View>;
  const details = <>
    {facts.length > 0 && <View style={styles.facts}>
      {facts.map(({ label, value }) => <View key={label} style={split ? [styles.fact, styles.splitFact] : styles.fact}>
        <Text style={styles.factLabel}>{label}</Text>
        <Text style={styles.factValue}>{value}</Text>
      </View>)}
    </View>}
    {product.description?.trim() && <Text style={layout === "detail" ? [styles.notes, styles.detailedNotes] : styles.notes}>{product.description.trim()}</Text>}
  </>;

  return <Page size={PAGE_SIZE} style={styles.page}>
    <Masthead vendor={vendor} label={categoryName} />
    <View style={styles.body}>
      {!hero && identity}
      {split ? <View style={styles.split}>
        <View style={styles.splitDetails}>{details}</View>
        <View style={styles.splitImage}><Image src={primary.public_url} style={imageStyle(primary)} /></View>
      </View> : <>
        {primary && <View style={hero ? [styles.productImage, heroSize] : styles.productImage}>
          <Image src={primary.public_url} style={imageStyle(primary, hero)} />
        </View>}
        {hero && identity}
        {details}
      </>}
      {options.length > 0 && <View style={styles.options}>
        <View style={styles.optionsHeader}>
          <Text style={styles.optionsHeading}>{product.options.length ? "Finish options" : "Additional views"}</Text>
          {options.length > optionLimit && <Text style={styles.optionsCount}>{optionLimit} of {options.length} shown</Text>}
        </View>
        <View style={styles.optionRow}>
          {options.slice(0, optionLimit).map(option => <View key={option.id} style={styles.option}>
            {option.image && <Image src={option.image.public_url} style={styles.optionImage} />}
            <Text style={styles.optionLabel}>{option.label}</Text>
            {option.detail && <Text style={styles.optionDetail}>{option.detail}</Text>}
          </View>)}
        </View>
      </View>}
    </View>
    <View style={styles.spacer} />
    <View style={styles.folio}>
      <Text style={styles.folioTitle}>{catalogueTitle}</Text>
      <Text style={styles.pageNumber} render={({ pageNumber }) => String(pageNumber).padStart(2, "0")} />
    </View>
  </Page>;
}

function wholeWord(word: string) {
  return [word];
}

function getPrimaryImage(product: ProductWithImages) {
  return product.images.find(image => image.is_primary && image.public_url) ?? product.images.find(image => image.public_url);
}

function groupProducts(categories: Category[], products: ProductWithImages[]) {
  const categoryById = new Map(categories.map(category => [category.id, category.name]));
  const groups = new Map<string, { name?: string; products: ProductWithImages[] }>();
  for (const product of products) {
    const key = product.category_id && categoryById.has(product.category_id) ? product.category_id : "";
    const name = categoryById.get(key);
    let group = groups.get(key);
    if (!group) {
      group = { name, products: [] };
      groups.set(key, group);
    }
    group.products.push(product);
  }
  return [...groups.values()];
}
