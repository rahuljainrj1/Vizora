// Specific product terms take priority over broad domains. Keep material and
// finish in their own fields, even when either word appears in a product name.
export const taxonomy = {
  Cabinets: {
    "Base Cabinets": /\b(?:base cabinet|base unit|under[- ]sink cabinet)s?\b/i,
    "Wall Cabinets": /\b(?:wall cabinet|wall unit|overhead cupboard)s?\b/i,
    "Tall Units": /\b(?:tall cabinet|tall unit|pantry cabinet|larder unit)s?\b/i,
    "Corner Units": /\b(?:corner cabinet|corner unit)s?\b/i,
  },
  "Cabinet Finishes": {
    "Decorative Laminates": /\b(?:decorative laminate|high[- ]pressure laminate|HPL sheet)s?\b/i,
    Veneers: /\b(?:wood veneer|veneer sheet)s?\b/i,
  },
  Countertops: {
    Worktops: /\b(?:countertop|worktop|work surface)s?\b/i,
    Slabs: /\b(?:(?:quartz|marble|granite|porcelain|stone) slab|solid surface sheet)s?\b/i,
  },
  Hardware: {
    Handles: /\b(?:cabinet handle|drawer pull|pull handle|cabinet knob)s?\b/i,
    Hinges: /\b(?:concealed hinge|cabinet hinge|cup hinge|euro hinge)s?\b/i,
    "Drawer Systems": /\b(?:drawer system|drawer slide|drawer runner|drawer organizer|concealed runner|drawer clip)s?\b/i,
  },
  Flooring: {
    "Floor Tiles": /\b(?:floor tile|paving tile)s?\b/i,
    "Floor Planks": /\b(?:floor plank|vinyl plank|engineered flooring)s?\b/i,
  },
  "Wall Coverings": {
    "Wall Panels": /\b(?:wall panel|wall cladding|acoustic panel)s?\b/i,
    Wallpaper: /\bwall ?paper\b/i,
    Backsplashes: /\bbacksplash(?:es)?\b/i,
  },
  Fixtures: {
    Sinks: /\b(?:(?:undermount|top[- ]mount|kitchen|farmhouse) sink)s?\b/i,
    Taps: /\b(?:mixer tap|kitchen faucet|kitchen tap)s?\b/i,
    Railings: /\b(?:railing|balustrade)s?\b/i,
    "Bathroom Accessories": /\b(?:bathroom accessor(?:y|ies)|soap dish|towel rack)s?\b/i,
  },
};

export const defaultThresholds = { medium: 0.6, high: 0.85 };

export function confidenceBand(score, { medium, high } = defaultThresholds) {
  return score >= high ? "high" : score >= medium ? "medium" : "low";
}

export function canonicalCategory(value) {
  const key = value?.trim().toLowerCase();
  const aliases = {
    "cabinet finish": "Cabinet Finishes", "counter tops": "Countertops",
    worktop: "Countertops", worktops: "Countertops", "cabinet hardware": "Hardware",
  };
  return Object.hasOwn(aliases, key) ? aliases[key] : Object.keys(taxonomy).find(category => category.toLowerCase() === key) ?? null;
}

export function classifyProduct(fields) {
  const explicit = canonicalCategory(fields.category);
  if (explicit) return { category: explicit, subcategory: null, score: 0.95 };
  const identify = value => Object.entries(taxonomy).flatMap(([category, children]) =>
    Object.entries(children).flatMap(([subcategory, rule]) => rule.test(value ?? "")
      ? [{ category, subcategory }] : []));
  for (const [value, score] of [[fields.productType, 0.95], [fields.name, 0.88], [fields.description, 0.63]]) {
    const matches = identify(value);
    if (matches.length === 1) return { ...matches[0], score };
    if (matches.length > 1) return null;
  }
  return null;
}

const normalize = value => value?.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase() || null;

export function groupRepeatedProducts(candidates) {
  const bySku = new Map();
  const results = [];
  for (const candidate of candidates) {
    const sku = normalize(candidate.fields.sku);
    const identity = normalize(candidate.fields.name);
    const key = sku && JSON.stringify([sku, identity]);
    const related = key ? bySku.get(key) ?? [] : [];
    const match = related.find(previous => previous.page !== candidate.page &&
      Object.entries(candidate.fields).every(([field, value]) =>
        !value || !previous.fields[field] || normalize(previous.fields[field]) === normalize(value)));
    if (!match) {
      results.push(candidate);
      if (key) bySku.set(key, [...related, candidate]);
      continue;
    }
    match.original.sources.push(...candidate.original.sources);
    match.original.imageOptions = [...(match.original.imageOptions ?? []), ...(candidate.original.imageOptions ?? [])];
    if (!match.image && candidate.image) {
      match.image = candidate.image;
      match.asset = candidate.asset;
      match.original.scores.image = candidate.original.scores.image;
    }
    for (const [field, value] of Object.entries(candidate.fields)) {
      if (!match.fields[field] && value) {
        match.fields[field] = value;
        match.original.fields[field] = candidate.original.fields[field];
        match.original.fieldScores[field] = candidate.original.fieldScores[field];
      }
    }
  }
  return results;
}

export function groupProductVariants(candidates) {
  const variationKeys = new Set(["sku", "colour", "finish", "variants", "tags"]);
  const families = new Map();
  for (const candidate of candidates) {
    const { fields } = candidate;
    if (!fields.name || !fields.model || !fields.sku || !(fields.colour || fields.finish)) continue;
    // Require an explicit shared model and identical non-variant fields.
    const key = JSON.stringify(Object.entries(fields).filter(([field]) => !variationKeys.has(field))
      .map(([field, value]) => [field, normalize(value)]));
    const family = families.get(key) ?? [];
    family.push(candidate);
    families.set(key, family);
  }
  const grouped = new Map();
  const absorbed = new Set();
  for (const family of families.values()) {
    if (family.length < 2 || new Set(family.map(item => normalize(item.fields.sku))).size !== family.length) continue;
    const labels = family.map(({ fields }) => [fields.colour, fields.finish].filter(Boolean).join(" / "));
    if (new Set(labels.map(normalize)).size !== family.length || family.some(({ fields }) => /[|\n\r]/.test(fields.sku))) continue;
    const variants = family.map(({ fields }, index) => `${fields.sku} | ${labels[index]}`).join("\n");
    if (variants.length > 8000 || family.some(({ fields }) => fields.variants)) continue;
    const [first, ...others] = family;
    others.forEach(item => absorbed.add(item));
    grouped.set(first, {
      ...first,
      image: null,
      asset: {},
      fields: { ...first.fields, sku: null, colour: null, finish: null, tags: first.fields.material, variants },
      original: {
        ...first.original, confidence: "low", reviewPriority: 0,
        scores: { ...first.original.scores, sku: 0, image: 0 },
        fieldScores: { ...first.original.fieldScores, sku: 0, colour: 0, finish: 0, variants: 0.45 },
        sources: family.flatMap(item => item.original.sources),
        imageOptions: family.flatMap(item => item.original.imageOptions ?? []),
      },
    });
  }
  return candidates.filter(item => !absorbed.has(item)).map(item => grouped.get(item) ?? item);
}

// Technical sheets frequently separate the product features from an ordering
// table. Only attach a continuation with an explicit part-number column plus
// a dimensional column, and only when the opening page identifies the product.
export function technicalSheet(text, nextText) {
  const lines = text.split("\n").map(line => line.trim()).filter(Boolean);
  const title = /^(.{3,100})\s+-\s+(.{5,70})$/.exec(lines[0] ?? "");
  const features = lines.slice(1, 6).findIndex(line => /^(?:product|technical) features$/i.test(line));
  if (!title || features < 0) return null;
  const productType = title[2];
  const category = classifyProduct({ productType });
  if (!category) return null;
  const specifications = lines.slice(features + 2).join("\n").split(/\n(?=dimensions\b|installation\b|assembly\b)/i)[0].trim();
  if (!specifications.startsWith("-") || specifications.length > 8000) return null;
  const model = /\b([A-Z]*\d{4,})$/i.exec(title[1])?.[1] ?? null;
  const finish = /^[-•]\s*finish:\s*(.+)$/im.exec(specifications)?.[1]?.replace(/\.$/, "") ?? null;
  const description = lines.slice(1, features + 1).join(" ") || null;
  const fields = { name: lines[0], productType, model, description, finish, specifications };
  const evidence = [lines[0], description, specifications].filter(Boolean).join("\n");

  const continuation = (nextText ?? "").split("\n").map(line => line.trim()).filter(Boolean);
  if (!/^(?:part|order(?:ing)?) numbers?$/i.test(continuation[0] ?? "")) return { fields, evidence };
  const header = continuation.findIndex(line => /\b(?:basic )?part number\s{2,}.*\blength\b/i.test(line));
  if (header < 0) return { fields, evidence };
  const columns = continuation[header].split(/\s{2,}/);
  const rows = [];
  const partRow = /(?:^|\s{2,})([A-Z0-9][A-Z0-9.-]{4,})\s{2,}(\d+(?:[.,]\d+)?)\s{2,}(\d+(?:[.,]\d+)?)$/i;
  for (let index = header + 1; index < continuation.length; index++) {
    const line = continuation[index];
    // A neighbouring drawing can contribute text before the SKU on the same row.
    const row = partRow.exec(line);
    if (!row && rows.length && partRow.test(continuation[index + 1] ?? "")) continue;
    if (!row || !/\d/.test(row[1]) || columns.length !== 3) break;
    rows.push(row.slice(1));
  }
  if (rows.length < 2 || new Set(rows.map(([sku]) => sku)).size !== rows.length) return { fields, evidence };
  fields.variants = rows.map(([sku, ...values]) =>
    `${sku} | ${values.map((value, index) => `${columns[index + 1]} ${value}`).join("; ")}`).join("\n");
  return { fields, evidence, continuation: [continuation[header], ...rows.map(row => row.join("  "))].join("\n") };
}

export function technicalAccessories(text) {
  const lines = text.split("\n").map(line => line.trim()).filter(Boolean);
  if (!/^(?:part|order(?:ing)?) numbers?$/i.test(lines[0] ?? "")) return [];
  return lines.flatMap((line, index) => {
    const accessory = /^(Clip)\s+([\d]{8,16})$/i.exec(line);
    const description = lines.slice(index + 1, index + 5).join(" ").match(/^Detail of (?:the )?[^.]*\bclip\b[^.]*\./i)?.[0];
    if (!accessory || !description) return [];
    return [{
      fields: { name: accessory[1], sku: accessory[2], productType: "Drawer clip", description },
      evidence: [line, description].join("\n"),
    }];
  });
}

// Scanned railing sheets print the SKU in a heading and the product name in
// the feature list. A code alone may also be a detail drawing or index entry.
export function railingSheet(text) {
  const lines = text.split("\n").map(line => line.trim().replace(/^[^\p{L}\p{N}]+/u, "")).filter(Boolean);
  if (/^(?:index|contents|table of contents)$/i.test(lines[0] ?? "")) return null;
  const railingType = /\b(?:bracket system|spigot bracket|balusters?|(?:glass|handrail) (?:fitting|railing) system|frameless glass fitting|continu(?:e|ous) (?:back )?profile)\b/i;
  const name = lines.find(line => line.length >= 12 && line.length <= 130 && railingType.test(line));
  const specs = lines.filter(line => /^(?:suitable for|also available for|this product can support|available finish(?:es)?|material grade|(?:AISI \d+ )?stainless steel|alumini?um \d{4})\b/i.test(line));
  if (!name || !specs.some(line => /glass thickness|glass height/i.test(line))) return null;
  const finish = specs.find(line => /^available finish(?:es)?\s*:/i.test(line));
  const material = specs.find(line => /^(?:(?:AISI \d+ )?stainless steel|alumini?um \d{4})\b/i.test(line));
  const brand = lines.some(line => /^TRUE\s*L?\s*INE\W*$/i.test(line)) ? "TRUELINE" : null;
  return {
    fields: { name: name.replace(/[.]$/, ""), productType: "Railing system", brand,
      specifications: specs.join("\n"), material, finish: finish?.split(":").slice(1).join(":").trim() },
    evidence: [name, ...specs].join("\n"),
  };
}

export function railingHeader(text) {
  const header = text.trim().replace(/^[^\p{L}\p{N}]+/u, "").toUpperCase();
  const match = /^([A-Z]{2,5})\s*(\d{1,6})(?:\s*\(\s*([A-Z])\s*\))?$/.exec(header);
  return match ? [match[1], match[2], match[3] && `(${match[3]})`].filter(Boolean).join(" ") : null;
}

export function captionedAccessories(text) {
  const records = text.split("\n").flatMap(line => {
    const entry = /^\s*([A-Z][A-Z &/]{5,60})\s*[-–]\s*([A-Z]{2,4})\s*(\d{2,6})\s*$/i.exec(line);
    if (!entry || !/\b(?:soap dish|toothbrush holder|paper holder|robe hook|napkin ring|towel (?:rod|rack|ring)|glass shelf)\b/i.test(entry[1])) return [];
    return [{ fields: { name: entry[1].trim(), sku: `${entry[2].toUpperCase()} ${entry[3]}`, productType: "Bathroom accessory" }, evidence: line.trim() }];
  });
  return records.length > 1 ? records : [];
}
