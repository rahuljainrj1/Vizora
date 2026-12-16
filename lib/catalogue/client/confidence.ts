import { fieldsSchema } from "../model.mjs";
import { type RecordInput, type Result, key } from "./types";

export function evaluate(input: RecordInput): Result {
  const warnings = new Set(input.warnings);
  const fields = fieldsSchema.parse(input.fields);
  const { evidence, photo, method } = input;
  const supported = (s?: string | null) => !!s && !!key(s) && key(evidence).includes(key(s));
  const amounts = Array.from(evidence.matchAll(/(₹|INR|Rs\.?|USD|\$|£|€)\s*([\d,]+(?:\.\d+)?)/gi), (m) =>
    m[2].replaceAll(",", ""),
  );
  const supportedPrice = (s: string) => amounts.includes(s);
  if (!input.verified) warnings.add("Unconfirmed layout");
  if (!supported(fields.name)) warnings.add("Missing or unsupported name");
  if (!photo && method !== "table") warnings.add("Missing product image");
  if (photo && (photo[2] - photo[0]) * (photo[3] - photo[1]) > 850000) warnings.add("Page-sized image");
  if ((fields.sku && !supported(fields.sku)) || (!fields.sku && /\b(sku|code)\s*:/i.test(evidence)))
    warnings.add("Unverified code");
  if (
    (fields.price && (!supportedPrice(fields.price) || !fields.currency)) ||
    (!fields.price && !input.options?.length && /[₹$£€]|\bMRP\b/i.test(evidence))
  )
    warnings.add("Unverified price");
  if (
    (!fields.dimensions && /\bsize\s*:/i.test(evidence)) ||
    (!fields.finish && !fields.finishOptions && /\bfinish\s*:/i.test(evidence))
  )
    warnings.add("Missing printed attributes");
  if (!fields.category) warnings.add("Missing category");
  for (const o of input.options ?? [])
    if (!o.label.split(/\s+/).every(supported) || !supportedPrice(o.price))
      warnings.add("Unverified price option");
  const scores: Record<string, number> = {
    identity: supported(fields.name) ? 1 : 0,
    layout: input.verified ? 1 : 0,
    attributes: warnings.has("Missing printed attributes") ? 0 : 1,
  };
  if (photo || warnings.has("Missing product image"))
    scores.image = photo && !warnings.has("Verify scanned image boundary") ? 1 : 0;
  if (fields.sku || warnings.has("Unverified code")) scores.sku = warnings.has("Unverified code") ? 0 : 1;
  if (fields.price || input.options?.length || warnings.has("Unverified price"))
    scores.price = warnings.has("Unverified price") ? 0 : 1;
  const weights: Record<string, number> = {
    identity: 25,
    image: 25,
    sku: 15,
    attributes: 15,
    price: 10,
    layout: 10,
  };
  const active = Object.keys(scores);
  const score = Math.round(
    (active.reduce((n, k) => n + scores[k] * weights[k], 0) * 100) / active.reduce((n, k) => n + weights[k], 0),
  );
  return { ...input, fields, warnings: [...warnings], score, scores, eligible: score >= 95 && !warnings.size };
}
