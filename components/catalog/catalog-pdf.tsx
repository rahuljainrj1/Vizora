"use client";

/* eslint-disable jsx-a11y/alt-text */

import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { Category, ProductWithImages, Vendor } from "@/lib/types";

type ProductLayout = "hero" | "image" | "compact" | "detail";

const PAGE_SIZE: [number, number] = [648, 864];
const PAPER = "#faf9f6";
const INK = "#242621";
const MUTED = "#575b53";
const LINE = "#d7d5ce";
const FRAME = "#eeece6";
const CAPTION = "#252923";
const LIGHT = "#f8f7f2";

const styles = StyleSheet.create({
  page: {
    paddingHorizontal: 30,
    paddingVertical: 26,
    backgroundColor: PAPER,
    color: INK,
    fontFamily: "Helvetica",
  },
  masthead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 20,
    minHeight: 32,
    marginBottom: 12,
  },
  brand: { flexDirection: "row", alignItems: "center", flex: 1, gap: 10 },
  logo: { width: 34, height: 34, objectFit: "contain" },
  brandName: { flex: 1, fontSize: 11, fontWeight: 700, lineHeight: 1.25, maxLines: 2, textOverflow: "ellipsis" },
  category: { maxWidth: "45%", textAlign: "right", fontSize: 10, color: MUTED, lineHeight: 1.25, maxLines: 2, textOverflow: "ellipsis" },
  stage: {
    position: "relative",
    flex: 1,
    justifyContent: "flex-end",
    overflow: "hidden",
    backgroundColor: FRAME,
  },
  imageWell: { position: "absolute", top: 0, right: 0, bottom: 79, left: 0 },
  heroWell: { bottom: 0 },
  image: { width: "100%", height: "100%", objectFit: "contain" },
  bleedImage: { objectFit: "cover" },
  textStage: { flexGrow: 0, flexBasis: "auto", backgroundColor: PAPER },
  textCaption: { margin: 0, width: "100%" },
  caption: {
    alignSelf: "flex-start",
    width: "88%",
    margin: 14,
    paddingHorizontal: 20,
    paddingVertical: 14,
    backgroundColor: CAPTION,
    color: LIGHT,
  },
  coverCaption: { width: "91%", paddingHorizontal: 24, paddingVertical: 20 },
  kicker: { color: "#e4dfd5", fontSize: 9, letterSpacing: 1, lineHeight: 1.2 },
  productTitle: { marginTop: 4, fontSize: 30, fontWeight: 700, lineHeight: 1.06, maxLines: 2 },
  coverTitle: { fontFamily: "Times-Roman", marginTop: 6, fontSize: 51, lineHeight: 1.02, maxLines: 3 },
  coverDescription: { marginTop: 10, fontSize: 12, color: "#eeebe2", lineHeight: 1.35, maxLines: 4 },
  facts: { flexDirection: "row", gap: 16, marginTop: 10, paddingTop: 8, borderTop: "1pt solid #6e7468" },
  fact: { flex: 1 },
  factLabel: { color: "#dedbcf", fontSize: 8, letterSpacing: 0.6, textTransform: "uppercase" },
  factValue: { marginTop: 3, fontSize: 11, lineHeight: 1.2, maxLines: 2 },
  notes: { marginTop: 12, fontSize: 11, lineHeight: 1.4, maxLines: 3, textOverflow: "ellipsis", color: MUTED },
  detailedNotes: { maxLines: 6 },
  options: { marginTop: 13 },
  optionsHeading: { fontSize: 10, fontWeight: 700, marginBottom: 7 },
  optionRow: { flexDirection: "row", gap: 9 },
  option: { flex: 1, maxWidth: 126, borderTop: `1pt solid ${LINE}`, paddingTop: 5 },
  optionImage: { width: "100%", height: 52, objectFit: "contain", backgroundColor: FRAME, marginTop: 5 },
  optionLabel: { fontSize: 9, fontWeight: 700, lineHeight: 1.2, maxLines: 2 },
  optionDetail: { marginTop: 2, fontSize: 8, color: MUTED, lineHeight: 1.2, maxLines: 2 },
  contact: { marginTop: 17, flexDirection: "row", gap: 16, borderTop: `1pt solid ${LINE}`, paddingTop: 10 },
  contactItem: { flex: 1 },
  contactLabel: { fontSize: 8, color: MUTED, letterSpacing: 0.7, textTransform: "uppercase" },
  contactValue: { marginTop: 4, fontSize: 10, lineHeight: 1.25, maxLines: 3 },
  folio: { marginTop: 14, paddingTop: 8, borderTop: `1pt solid ${LINE}`, flexDirection: "row", gap: 12 },
  folioTitle: { flex: 1, fontSize: 9, color: MUTED, maxLines: 1 },
  pageNumber: { fontSize: 9, color: MUTED },
  spacer: { flex: 1 },
});

export function CatalogPdfDocument({
  vendor,
  categories,
  products,
  title,
  coverTitle,
  description,
  layoutByProduct,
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
  const coverImage = products.filter((product) => product.featured).map(getPrimaryImage).find(Boolean)
    ?? products.map(getPrimaryImage).find(Boolean);
  const contact = [
    { label: "Contact", value: vendor.contact_name },
    { label: "Phone", value: vendor.phone },
    { label: "Email", value: vendor.email },
    { label: vendor.website ? "Website" : "Address", value: vendor.website || vendor.address },
  ].filter((item) => item.value);

  return (
    <Document title={title} author={vendor.business_name}>
      <Page size={PAGE_SIZE} style={styles.page}>
        <Masthead vendor={vendor} label="Showroom catalogue" />
        <View style={styles.stage}>
          {coverImage && (
            <View style={[styles.imageWell, styles.heroWell]}>
              <Image src={coverImage.public_url} style={[styles.image, styles.bleedImage]} />
            </View>
          )}
          <View style={[styles.caption, styles.coverCaption]}>
            <Text style={styles.coverTitle}>{coverTitle || title}</Text>
            {description && <Text style={styles.coverDescription}>{description}</Text>}
          </View>
        </View>
        {contact.length > 0 && (
          <View style={styles.contact}>
            {contact.map(({ label, value }) => (
              <View key={label} style={styles.contactItem}>
                <Text style={styles.contactLabel}>{label}</Text>
                <Text style={styles.contactValue}>{value}</Text>
              </View>
            ))}
          </View>
        )}
      </Page>

      {grouped.flatMap(({ name, products: group }) => group.map((product) => (
        <ProductPage
          key={product.id}
          product={product}
          vendor={vendor}
          categoryName={name}
          catalogueTitle={coverTitle || title}
          layout={layoutByProduct?.[product.id] ?? "image"}
        />
      )))}
    </Document>
  );
}

function Masthead({ vendor, label }: { vendor: Vendor; label: string }) {
  return (
    <View style={styles.masthead}>
      <View style={styles.brand}>
        {vendor.logo_url && <Image src={vendor.logo_url} style={styles.logo} />}
        <Text style={styles.brandName}>{vendor.business_name}</Text>
      </View>
      <Text style={styles.category}>{label}</Text>
    </View>
  );
}

function ProductPage({
  product,
  vendor,
  categoryName,
  catalogueTitle,
  layout,
}: {
  product: ProductWithImages;
  vendor: Vendor;
  categoryName: string;
  catalogueTitle: string;
  layout: ProductLayout;
}) {
  const primary = getPrimaryImage(product);
  const optionLimit = layout === "compact" ? 3 : 6;
  const options = product.options.length
    ? product.options.map((option) => ({
        id: option.id,
        label: option.label,
        detail: option.finish_color,
        image: product.images.find((image) => image.id === option.image_id),
      }))
    : product.images.filter((image) => image.id !== primary?.id).map((image, index) => ({
        id: image.id,
        label: image.alt_text || `View ${index + 2}`,
        detail: null,
        image,
      }));
  const facts = [
    { label: "Material", value: product.material_type },
    { label: "Finish", value: product.finish_color },
  ].filter((fact) => fact.value?.trim());

  return (
    <Page size={PAGE_SIZE} style={styles.page}>
      <Masthead vendor={vendor} label={categoryName} />
      <View style={primary ? styles.stage : [styles.stage, styles.textStage]}>
        {primary && (
          <View style={layout === "hero" ? [styles.imageWell, styles.heroWell] : styles.imageWell}>
            <Image src={primary.public_url} style={layout === "hero" ? [styles.image, styles.bleedImage] : styles.image} />
          </View>
        )}
        <View style={primary ? styles.caption : [styles.caption, styles.textCaption]}>
          <Text style={styles.kicker}>{product.sku}</Text>
          <Text style={styles.productTitle}>{product.name}</Text>
          {facts.length > 0 && (
            <View style={styles.facts}>
              {facts.map(({ label, value }) => (
                <View key={label} style={styles.fact}>
                  <Text style={styles.factLabel}>{label}</Text>
                  <Text style={styles.factValue}>{value}</Text>
                </View>
              ))}
            </View>
          )}
        </View>
      </View>

      {product.description?.trim() && (
        <Text style={layout === "detail" ? [styles.notes, styles.detailedNotes] : styles.notes}>{product.description}</Text>
      )}
      {options.length > 0 && (
        <View style={styles.options}>
          <Text style={styles.optionsHeading}>
            {product.options.length ? "Finish options" : "Additional views"}
            {options.length > optionLimit ? ` · ${optionLimit} of ${options.length}` : ""}
          </Text>
          <View style={styles.optionRow}>
            {options.slice(0, optionLimit).map((option) => (
              <View key={option.id} style={styles.option}>
                <Text style={styles.optionLabel}>{option.label}</Text>
                {option.detail && <Text style={styles.optionDetail}>{option.detail}</Text>}
                {option.image && <Image src={option.image.public_url} style={styles.optionImage} />}
              </View>
            ))}
          </View>
        </View>
      )}
      {!primary && <View style={styles.spacer} />}
      <View style={styles.folio}>
        <Text style={styles.folioTitle}>{catalogueTitle}</Text>
        <Text style={styles.pageNumber} render={({ pageNumber }) => String(pageNumber).padStart(2, "0")} />
      </View>
    </Page>
  );
}

function getPrimaryImage(product: ProductWithImages) {
  return product.images.find((image) => image.is_primary) ?? product.images[0];
}

function groupProducts(categories: Category[], products: ProductWithImages[]) {
  const categoryById = new Map(categories.map((category) => [category.id, category.name]));
  const groups = new Map<string, { name: string; products: ProductWithImages[] }>();

  for (const product of products) {
    const key = product.category_id && categoryById.has(product.category_id) ? product.category_id : "";
    let group = groups.get(key);
    if (!group) {
      group = { name: categoryById.get(key) ?? "Uncategorized", products: [] };
      groups.set(key, group);
    }
    group.products.push(product);
  }

  return [...groups.values()];
}
