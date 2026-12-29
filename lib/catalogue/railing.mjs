// Derived browsing groups never overwrite supplier categories or imply a fit.
export const railGroups = ["Railing systems", "Handrails", "Base profiles", "Glass panels", "Connectors", "Accessories", "Installation"];

export function railGroup(product, dedicated = false) {
  const a = product.catalogue_attributes ?? {};
  const category = typeof product.category === "string" ? product.category : product.category?.name;
  const text = [product.name, product.sku, a.parentSku, a.productType, a.subcategory, a.category, category].join(" ");
  const explicit = railGroups.find(group => group.toLowerCase() === category?.trim().toLowerCase());
  if (explicit && (dedicated || !["Accessories", "Installation", "Connectors", "Glass panels", "Base profiles"].includes(explicit))) return explicit;
  const rail = /\b(?:railings?|hand[ -]?rails?|balustrades?|balusters?|spigots?|guardrails?|glass clamps?|CHR-|CSHR-|CRS-|CRE-|CBP[- ]|BRCV[- ])\b/i.test(text);
  if (/^CBP-\d+$/i.test(product.sku ?? "")) return "Base profiles";
  if (/^CBP \d+ /i.test(product.sku ?? "")) return "Accessories";
  if (/^(?:CRE|CRAJ)-\d+/i.test(product.sku ?? "")) return "Connectors";
  if (!rail && !dedicated) return null;
  const item = [product.name, product.sku, a.productType, a.subcategory, category].join(" ");
  if (/\b(?:installation|labou?r|fitting charges)\b/i.test(item)) return "Installation";
  if (/\b(?:glass to handrail|jointers?|connectors?|bends?|elbows?|couplers?|WC)\b/i.test(item)) return "Connectors";
  if (/\b(?:CRS-\d+|studs?|end ?caps?|EC|clamps?|gaskets?|screws?|covers?|brackets?|spigots?|accessories)\b/i.test(item) && !/\bsystem\b/i.test(product.name ?? "")) return "Accessories";
  if (/^CSHR-\d+\s*\((?:90|180)[°º]\)/i.test(product.sku ?? "")) return "Connectors";
  if (/\b(?:hand[ -]?rails?|CS?HR-)/i.test(item)) return "Handrails";
  if (/\b(?:base profiles?|base shoes?|base channels?|CBP[- ])/i.test(item)) return "Base profiles";
  if (/\bglass (?:panels?|sheets?)\b/i.test(item)) return "Glass panels";
  if (/\b(?:railings?|balustrades?|guardrails?|BRCV[- ])\b/i.test(item)) return "Railing systems";
  return null;
}

// Only explicit, unambiguous supplier rates may populate an estimate.
export function variantRate(label) {
  const match = /(?:^|\s)(INR|₹|USD|EUR|GBP)\s*(\d{1,8}|\d{1,3}(?:,\d{3})+)(\.\d{1,4})?\s*\/?\s*(RFT|RMT|SFT|SQFT|SQM|PCS?|EACH|SET)\s*$/i.exec(label);
  if (!match || /(?:INR|₹|USD|EUR|GBP)\s*\d/i.test(label.slice(0,match.index))) return null;
  return { currency: match[1] === "₹" ? "INR" : match[1].toUpperCase(),
    price: match[2].replaceAll(",", "") + (match[3] ?? ""), unit: match[4].toUpperCase() };
}

export function variantRange(options) {
  if (!options?.length) return "";
  const rates = options.map(o => variantRate(o.label));
  const first = rates[0];
  if (!first || rates.some(r => !r || r.currency !== first.currency || r.unit !== first.unit)) return "";
  const values = rates.map(r => Number(r.price));
  const min = Math.min(...values), max = Math.max(...values);
  const fmt = new Intl.NumberFormat("en-IN", {style:"currency", currency:first.currency, minimumFractionDigits:0, maximumFractionDigits:4});
  return (min === max ? fmt.format(min) : fmt.format(min) + "–" + fmt.format(max)) + " / " + first.unit;
}

export function productRate(product) {
  const attrs = product.catalogue_attributes;
  if (attrs?.price && attrs.currency && attrs.pricingUnit) {
    return variantRate([attrs.currency, attrs.price, attrs.pricingUnit].join(" "));
  }
  return null;
}

export function rateSummary(product) {
  const range = variantRange(product.options ?? product.variants);
  if (range) return range;
  const rate = productRate(product);
  const attrs = product.catalogue_attributes;
  if (!rate && attrs?.price && attrs.currency && !attrs.pricingUnit) {
    const raw = String(attrs.price).replaceAll(",", "");
    if (/^\d+(?:\.\d{1,4})?$/.test(raw) && /^(INR|USD|GBP|EUR)$/.test(attrs.currency)) {
      return new Intl.NumberFormat("en-IN", {style:"currency", currency:attrs.currency, minimumFractionDigits:0, maximumFractionDigits:4}).format(Number(raw));
    }
  }
  return rate ? variantRange([{label: [rate.currency,rate.price,rate.unit].join(" ")}]) : "";
}

// Resolve only the chosen finish. Never substitute a range or a different unit.
export function railingPrice(product, part, amount) {
  const variant = product.options.find(o => o.id === part.variant);
  const rate = variant ? variantRate(variant.label) :
    part.variant || product.options.length ? null : productRate(product);
  const matchesUnit = !!rate && (part.basis === "Running foot" ? rate.unit === "RFT" :
    part.basis === "Running metre" ? rate.unit === "RMT" :
    part.basis !== "Reference only" && ["EACH","PC","PCS"].includes(rate.unit));
  const cents = matchesUnit && +amount > 0 && +rate.price > 0
    ? Math.round(Number((+amount * +rate.price * 100).toPrecision(15))) : null;
  return {variant, rate, matchesUnit, cents: Number.isSafeInteger(cents) ? cents : null};
}
