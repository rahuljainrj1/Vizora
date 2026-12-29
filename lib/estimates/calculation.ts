import { variantRate } from "../catalogue/railing.mjs";
import type { Resolution, SelectionState } from "./selection";
import { z } from "zod";

export const units = [
  "Each", "Set", "Square foot", "Running foot", "Square metre",
  "Running metre", "Fixed amount", "Custom",
] as const;

export const currencies = ["INR", "USD", "EUR", "GBP"] as const;

const decimalPattern = /^\d{1,8}(\.\d{1,4})?$/;
const decimal = z.string().regex(decimalPattern, "Use a non-negative number with up to four decimal places.");
const rate = decimal.refine((value) => scaled(value) <= BigInt(1_000_000), "Rates must be between 0 and 100.");
const notes = z.string().max(4000);

export const pricingSchema = z.object({
  currency: z.enum(currencies),
  discountType: z.enum(["percent", "fixed"]),
  discountValue: decimal,
  taxRate: rate,
  notes,
  assumptions: notes,
  customerNotes: notes.optional(),
  customerAssumptions: notes.optional(),
  customerExclusions: notes.optional(),
  customerDecisions: notes.optional(),
}).superRefine(({ discountType, discountValue }, ctx) => {
  if (discountType === "percent" && scaled(discountValue) > BigInt(1_000_000)) {
    ctx.addIssue({ code: "custom", message: "Percentage discount must be between 0 and 100." });
  }
});

export const lineInputSchema = z.object({
  id: z.uuid(),
  productId: z.uuid().nullable(),
  name: z.string().trim().max(300),
  variantId: z.union([z.uuid(), z.literal("base")]).nullable(),
  enteredSku: z.string().trim().max(120),
  quantity: decimal.refine((value) => scaled(value) > BigInt(0), "Quantity must be greater than zero."),
  unit: z.enum(units),
  customUnit: z.string().trim().max(80),
  unitPrice: z.union([z.literal(""), decimal]),
  notes,
}).superRefine((line, ctx) => {
  if (!line.productId && !line.name) ctx.addIssue({ code: "custom", message: "Enter a name for each manual charge." });
  if (line.unit === "Custom" && !line.customUnit) ctx.addIssue({ code: "custom", message: "Name each custom unit." });
});

export const saveSchema = z.object({
  version: z.number().int().positive(),
  saveId: z.uuid(),
  pricing: pricingSchema,
  lines: z.array(lineInputSchema).max(500),
}).refine(({ lines }) => new Set(lines.map(({ id }) => id)).size === lines.length, "Each line must have a unique ID.");

export type Pricing = z.infer<typeof pricingSchema>;
export type LineInput = z.infer<typeof lineInputSchema>;
export type Variant = { id: string; label: string; sku: string; finish?: string };
export type ProductSnapshot = { defaultUnit?: LineInput["unit"]; rate?: NonNullable<ReturnType<typeof variantRate>>; id: string; name: string; sku: string; description: string; finish: string; material?: string; colour?: string; imagePath?: string; variants: Variant[] };
export type EstimateLine = LineInput & { snapshot: ProductSnapshot | null };
export type Worksheet = { pricing: Pricing; lines: EstimateLine[] };
export type Estimate = {
  id: string;
  estimate_number: number;
  quote_token?: string | null;
  responded_at?: string | null;
  change_request?: string | null;
  revised_from?: string | null;
  session_id: string;
  revision: number;
  status: string;
  version: number;
  last_save_id: string | null;
  created_at: string;
  selection_baseline: Record<string, SelectionState> | null;
  selection_resolutions: Record<string, Resolution>;
  worksheet: Worksheet;
  totals: ReturnType<typeof calculateEstimate>;
};

const supplierUnits: Record<string, LineInput["unit"]> = {
  RFT: "Running foot", RMT: "Running metre", SFT: "Square foot", SQFT: "Square foot",
  SQM: "Square metre", PCS: "Each", PC: "Each", EACH: "Each", SET: "Set",
};

export function supplierTerms(snapshot: ProductSnapshot, variantId: string | null, currency: string, enteredSku = "") {
  const variant = snapshot.variants.find(item => item.id === variantId);
  const rate = variantId === "base" ? snapshot.rate : variantRate(variant?.label ?? "");
  const unit = (rate && supplierUnits[rate.unit]) || snapshot.defaultUnit || "Each";
  const sku = variantId === "base" ? snapshot.sku : variant?.sku;
  const unitPrice = rate && rate.currency === currency && supplierUnits[rate.unit] &&
    (sku || enteredSku.trim()) && decimalPattern.test(rate.price) ? rate.price : "";
  return { unit, unitPrice };
}

export function newEstimateLine(id: string, snapshot: ProductSnapshot | null, name = "", currency = "INR"): EstimateLine {
  return {
    id, productId: snapshot?.id ?? null, name,
    snapshot, variantId: snapshot?.variants.length ? null : "base",
    enteredSku: "", quantity: "1", customUnit: "", notes: "",
    ...(snapshot ? supplierTerms(snapshot, snapshot.variants.length ? null : "base", currency) :
      {unit: "Fixed amount" as const, unitPrice: ""}),
  };
}

export function selectedSku(line: EstimateLine) {
  const { snapshot, variantId } = line;
  if (!snapshot || !variantId) return "";
  const sku = variantId === "base" ? snapshot.sku : snapshot.variants.find(({ id }) => id === variantId)?.sku;
  return sku || line.enteredSku.trim();
}

export function needsProductDetails(line: EstimateLine) {
  return Boolean(line.snapshot && (!line.variantId || !selectedSku(line)));
}

function scaled(value: string): bigint {
  if (!decimalPattern.test(value)) return BigInt(0);
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole + fraction.padEnd(4, "0"));
}

function rounded(numerator: bigint, divisor: bigint) {
  return (numerator + divisor / BigInt(2)) / divisor;
}

function money(minor: bigint) {
  const digits = minor.toString().padStart(3, "0");
  return digits.slice(0, -2) + "." + digits.slice(-2);
}

export function calculateEstimate({ pricing, lines }: Worksheet) {
  const settings = pricingSchema.safeParse(pricing);
  let products = BigInt(0);
  let charges = BigInt(0);
  const lineTotals = lines.map((line) => {
    if (needsProductDetails(line) || line.unitPrice === "" || !lineInputSchema.safeParse(line).success) return null;
    const total = rounded(scaled(line.quantity) * scaled(line.unitPrice), BigInt(1_000_000));
    if (line.productId) products += total;
    else charges += total;
    return money(total);
  });
  const base = products + charges;
  const incomplete = !lines.length || lineTotals.includes(null);
  const ready = settings.success && !incomplete;
  const { discount, excessiveDiscount, tax, taxable } = applyPricing(base, settings, ready);
  return {
    lineTotals,
    subtotal: money(products),
    additionalCharges: money(charges),
    discount: ready && !excessiveDiscount ? money(discount) : null,
    tax: tax === null ? null : money(tax),
    grandTotal: tax === null ? null : money(taxable + tax),
    excessiveDiscount,
  };
}

function applyPricing(base: bigint, settings: ReturnType<typeof pricingSchema.safeParse>, ready: boolean) {
  const discount = settings.success && settings.data.discountType === "fixed"
    ? rounded(scaled(settings.data.discountValue), BigInt(100))
    : settings.success ? rounded(base * scaled(settings.data.discountValue), BigInt(1_000_000)) : BigInt(0);
  const excessiveDiscount = ready && discount > base;
  const taxable = base - discount;
  const tax = ready && settings.success && !excessiveDiscount
    ? rounded(taxable * scaled(settings.data.taxRate), BigInt(1_000_000))
    : null;

  return { discount, excessiveDiscount, tax, taxable };
}

// Work from the exact published line totals. No worksheet data goes to the browser.
export function removalPreviews(pricing: Pricing, totals: ReturnType<typeof calculateEstimate>) {
  const settings = pricingSchema.safeParse(pricing);
  const cents = (value: string) => {
    const [whole, fraction = ""] = value.split(".");
    return BigInt(whole + fraction.padEnd(2, "0"));
  };
  const base = cents(totals.subtotal) + cents(totals.additionalCharges);
  return totals.lineTotals.map(amount => {
    if (!settings.success || !amount || !totals.grandTotal || totals.lineTotals.length < 2) return null;
    const { taxable, tax } = applyPricing(base - cents(amount), settings, true);
    if (tax === null || taxable < BigInt(0)) return null;
    const total = taxable + tax;
    const saving = cents(totals.grandTotal) - total;
    return saving > BigInt(0) ? { total: money(total), saving: money(saving) } : null;
  });
}
