/* eslint-disable jsx-a11y/alt-text */
import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { selectedSku, type Estimate } from "./calculation";
import type { Vendor } from "@/lib/types";

const styles = StyleSheet.create({
  page: { paddingTop: 48, paddingBottom: 50, paddingHorizontal: 38, fontFamily: "Helvetica", fontSize: 9, lineHeight: 1.35, color: "#202522" },
  masthead: { flexDirection: "row", justifyContent: "space-between", gap: 24, marginBottom: 20, borderBottom: "1pt solid #414846", paddingBottom: 14 },
  logo: { width: 90, height: 38, objectFit: "contain", objectPosition: "left", marginBottom: 5 },
  showroom: { fontSize: 15, lineHeight: 1.2, fontWeight: 700, marginBottom: 4 },
  title: { fontSize: 24, lineHeight: 1.2, fontWeight: 700, letterSpacing: 1.1 },
  customer: { marginBottom: 18 },
  table: { flexDirection: "row", gap: 6, paddingVertical: 7, paddingHorizontal: 5, borderTop: "0.6pt solid #c9ceca" },
  tableHeader: { backgroundColor: "#eff1ef", fontWeight: 700, fontSize: 8 },
  continuationLabels: { fontWeight: 700, fontSize: 8, borderTopWidth: 0, width: 519 },
  continuation: { position: "absolute", top: 18, left: 38, right: 38 },
  product: { width: 135 },
  sku: { width: 75 },
  skuCode: { fontFamily: "Courier", fontSize: 8.5 },
  quantity: { width: 45, textAlign: "right", fontSize: 8 },
  unit: { width: 54 },
  price: { width: 67, textAlign: "right", fontSize: 8 },
  total: { flex: 1, textAlign: "right", fontSize: 8 },
  image: { marginTop: 4, width: 38, height: 32, objectFit: "contain", objectPosition: "left" },
  muted: { color: "#4b534d" },
  description: { fontSize: 8.5, paddingLeft: 5, marginBottom: 6, color: "#4b534d" },
  summary: { width: 265, alignSelf: "flex-end", marginTop: 15, borderTop: "1pt solid #414846", paddingTop: 4 },
  amount: { flexDirection: "row", justifyContent: "space-between", gap: 10, paddingVertical: 3 },
  grand: { fontWeight: 700, fontSize: 11, borderTop: "1pt solid #414846", marginTop: 3, paddingTop: 7 },
  note: { marginTop: 13 },
  heading: { fontWeight: 700, fontSize: 10, marginBottom: 3 },
  footer: { position: "absolute", bottom: 24, left: 38, right: 38, height: 20, borderTop: "0.6pt solid #c9ceca", paddingTop: 5 },
  footerText: { fontSize: 8, color: "#4b534d" },
  right: { textAlign: "right" },
});
const columns = [styles.product, styles.sku, styles.quantity, styles.unit, styles.price, styles.total];
const labels = ["Product", "SKU / Variant", "Quantity", "Unit", "Unit price", "Total"];
const bold = { fontWeight: 700 } as const;

// Give very long identifiers and URLs breakpoints without truncating the saved text.
const wrapWord = (word: string) => word.match(/.{1,10}/gu) ?? [word];

function formatMoney(value: string, currency: string, unitPrice = false) {
  const [whole, fraction = ""] = value.split(".");
  const digits = unitPrice ? fraction.replace(/0+$/, "").padEnd(2, "0") : fraction;
  return `${currency} ${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${digits}`;
}

function TableHeader({ continuation = false }: { continuation?: boolean }) {
  const cells = labels.map((label, index) => <Text key={label} style={columns[index]}>{label}</Text>);
  const content = (
    <View style={[styles.table, continuation ? styles.continuationLabels : styles.tableHeader]} minPresenceAhead={32}>
      {cells}
    </View>
  );
  return continuation
    ? <View fixed style={styles.continuation} render={({ pageNumber }) => pageNumber > 1 ? content : null} />
    : content;
}

export function EstimateDocument({ estimate, totals, vendor, session, logo, images }: {
  estimate: Estimate;
  totals: ReturnType<typeof import("./calculation").calculateEstimate>;
  vendor: Pick<Vendor, "business_name" | "address" | "phone" | "email" | "website">;
  session: { title: string; customer_name: string | null };
  logo?: Buffer;
  images: Map<string, Buffer>;
}) {
  const { pricing, lines } = estimate.worksheet;
  const reference = `EST-${estimate.estimate_number}`;
  const money = (value: string, unitPrice = false) => formatMoney(value, pricing.currency, unitPrice);
  const notes = [
    ["Customer notes", pricing.customerNotes],
    ["Pricing assumptions", pricing.customerAssumptions],
    ["Exclusions", pricing.customerExclusions],
    ["Unresolved decisions", pricing.customerDecisions],
  ];
  const amounts = [
    ["Product subtotal", totals.subtotal],
    ["Additional charges", totals.additionalCharges],
    ["Discount", totals.discount && Number(totals.discount) ? `- ${money(totals.discount)}` : money("0.00")],
    ["Tax", Number(pricing.taxRate) > 0 ? totals.tax : null],
    ["Estimated grand total", totals.grandTotal],
  ];
  const created = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(estimate.created_at));

  return (
    <Document title={`Estimate ${reference}`} author={vendor.business_name}>
      <Page size="A4" style={styles.page}>
        <TableHeader continuation />
        <View fixed style={styles.footer}>
          <Text style={styles.footerText}>{reference}</Text>
        </View>
        <View style={styles.masthead}>
          <View style={{ flex: 1 }}>
            {logo && <Image src={logo} style={styles.logo} />}
            <Text style={styles.showroom}>{vendor.business_name}</Text>
            {[vendor.address, vendor.phone, vendor.email, vendor.website].filter(Boolean).map((value, index) => (
              <Text key={index} hyphenationCallback={wrapWord} style={styles.muted}>{value}</Text>
            ))}
          </View>
          <View>
            <Text style={[styles.title, styles.right]}>ESTIMATE</Text>
            <Text style={[bold, styles.right]}>{reference}</Text>
            <Text style={styles.right}>{created}</Text>
            <Text style={[styles.muted, styles.right]}>Revision {estimate.revision} · Saved version {estimate.version}</Text>
          </View>
        </View>
        <View style={styles.customer} wrap={false}>
          {session.customer_name?.trim() && <Text><Text style={bold}>Customer  </Text>{session.customer_name}</Text>}
          {session.title.trim() && <Text><Text style={bold}>Project  </Text>{session.title}</Text>}
        </View>
        <TableHeader />
        {lines.map((line, index) => {
          const { snapshot } = line;
          const variant = snapshot?.variants.find(({ id }) => id === line.variantId);
          const details = [snapshot?.material, snapshot?.colour, variant?.finish, snapshot?.finish].filter(Boolean).filter((value, index, values) => values.indexOf(value) === index).join(" · ");
          const image = snapshot?.imagePath ? images.get(snapshot.imagePath) : undefined;
          return (
            <View key={line.id}>
              <View style={styles.table} wrap={false} minPresenceAhead={snapshot?.description?.trim() ? 14 : 0}>
                <View style={styles.product}>
                  <Text style={bold} hyphenationCallback={wrapWord}>{snapshot?.name ?? line.name}</Text>
                  {!!details && <Text style={styles.muted} hyphenationCallback={wrapWord}>{details}</Text>}
                  {image && <Image src={image} style={styles.image} />}
                </View>
                <View style={styles.sku}>
                  {snapshot && <Text style={styles.skuCode}>{selectedSku(line).match(/.{1,14}/gu)?.join("\n")}</Text>}
                  {variant?.label && <Text style={styles.muted} hyphenationCallback={wrapWord}>{variant.label}</Text>}
                </View>
                <Text style={[styles.quantity, ...(line.quantity.length > 10 ? [{ fontSize: 6.5 }] : [])]}>{line.quantity}</Text>
                <Text style={styles.unit} hyphenationCallback={wrapWord}>{line.unit === "Custom" ? line.customUnit : line.unit}</Text>
                <Text style={styles.price}>{money(line.unitPrice, true)}</Text>
                <Text style={styles.total}>{money(totals.lineTotals[index]!)}</Text>
              </View>
              {snapshot?.description?.trim() && (
                <Text style={styles.description} orphans={2} widows={2} hyphenationCallback={wrapWord}>{snapshot.description}</Text>
              )}
            </View>
          );
        })}
        <View style={styles.summary} wrap={false}>
          {amounts.map(([label, value]) => value !== null && (
            <View key={label} style={label === "Estimated grand total" ? [styles.amount, styles.grand] : styles.amount}>
              <Text>{label}</Text>
              <Text>{label === "Discount" ? value : money(value)}</Text>
            </View>
          ))}
        </View>
        {notes.map(([label, value]) => value?.trim() && (
          <View key={label} style={styles.note}>
            <Text style={styles.heading} minPresenceAhead={26}>{label}</Text>
            <Text orphans={2} widows={2} hyphenationCallback={wrapWord}>{value}</Text>
          </View>
        ))}
      </Page>
    </Document>
  );
}
