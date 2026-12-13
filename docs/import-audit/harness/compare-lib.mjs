// Pure comparison logic for the import-audit harness. No I/O, so it can be self-tested.
// Result shape: written by run-extractor.mjs (schemaVersion 2).
// Truth shape:  see ground-truth.template.json and README.md.

export const SCHEMA_VERSION = 2;
export const IMAGE_TYPES = ["swatch", "photograph", "other"];

export const norm = value => String(value ?? "").normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
const tokenKey = value => norm(value).split(/[^\p{L}\p{N}]+/u).filter(Boolean).sort().join(" ");
const isEmpty = value => value === null || value === undefined || String(value).trim() === "";
const baseName = value => String(value ?? "").split("/").pop();
const rate = (numerator, denominator) => denominator ? numerator / denominator : null;

// ---- Price -----------------------------------------------------------------
// Strips currency symbols/codes and thousands separators, then compares numerically.
// Ambiguity: "1.200" is read as 1.2 (a dot is always a decimal point unless a comma
// follows it later, as in "1.200,50"). A lone comma followed by 1-2 digits ("12,5") is
// read as a decimal comma; every other comma is a thousands separator ("1,20,000").
export function parsePrice(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  let text = String(value).replace(/rs\.?|inr|usd|eur|gbp|[₹$€£¥]/gi, "").replace(/\s+/g, "");
  if (!/^-?[\d.,]+$/.test(text)) return null;
  const comma = text.includes(","), dot = text.includes(".");
  if (comma && dot) {
    const decimal = text.lastIndexOf(",") > text.lastIndexOf(".") ? "," : ".";
    const thousands = decimal === "," ? "." : ",";
    text = text.split(thousands).join("").replace(decimal, ".");
  } else if (comma) {
    text = /^-?\d+,\d{1,2}$/.test(text) ? text.replace(",", ".") : text.replaceAll(",", "");
  }
  const number = Number(text);
  return Number.isFinite(number) ? number : null;
}

export function priceEqual(expected, actual) {
  const left = parsePrice(expected), right = parsePrice(actual);
  if (left !== null && right !== null) return Math.abs(left - right) < 1e-9;
  return norm(expected) === norm(actual);
}

// ---- Field status ----------------------------------------------------------
// undefined expected  -> not labelled, skipped (returns null)
// null/"" expected    -> labelled as "should be empty"
export function fieldStatus(field, expected, actual) {
  if (expected === undefined) return null;
  if (isEmpty(expected)) return isEmpty(actual) ? "correct" : "extra";
  if (isEmpty(actual)) return "missing";
  const same = field === "price" ? priceEqual(expected, actual) : norm(expected) === norm(actual);
  return same ? "correct" : "wrong";
}

// ---- Ground-truth validation ----------------------------------------------
export function validateTruth(truth, result) {
  const errors = [], warnings = [];
  if (!truth || typeof truth !== "object" || !Array.isArray(truth.pages)) {
    return { errors: ["Ground truth must be an object with a pages array."], warnings, status: "INVALID" };
  }
  const seen = new Set();
  const files = new Set((result.assets ?? []).filter(asset => asset.kind === "image").map(asset => asset.name));
  for (const [index, page] of truth.pages.entries()) {
    const where = `pages[${index}]`;
    if (!Number.isInteger(page?.page) || page.page < 1) { errors.push(`${where}: page must be a positive integer.`); continue; }
    if (result.pages && page.page > result.pages) errors.push(`${where}: page ${page.page} is beyond the PDF's ${result.pages} pages.`);
    if (seen.has(page.page)) errors.push(`${where}: page ${page.page} is listed more than once.`);
    seen.add(page.page);
    if (page.labelled === false) continue;
    if (!Array.isArray(page.products)) { errors.push(`${where}: products must be an array (use [] for "checked, no products").`); continue; }
    for (const [at, product] of page.products.entries()) {
      const name = `${where}.products[${at}]`;
      if (isEmpty(product?.name)) errors.push(`${name}: name is required.`);
      if (product?.keyAttributes !== undefined && (typeof product.keyAttributes !== "object" || product.keyAttributes === null || Array.isArray(product.keyAttributes))) {
        errors.push(`${name}: keyAttributes must be an object.`);
      }
      if (product?.imageType !== undefined && !IMAGE_TYPES.includes(product.imageType)) {
        errors.push(`${name}: imageType must be one of ${IMAGE_TYPES.join(", ")}.`);
      }
      const image = product?.expectedImage;
      if (image !== undefined && (typeof image !== "string" || !image.trim())) {
        errors.push(`${name}: expectedImage must be "none" or a filename from runs/<pdf>/images/.`);
      } else if (typeof image === "string" && image !== "none" && !files.has(baseName(image))) {
        warnings.push(`${name}: expectedImage "${image}" is not among this run's images; it will count as a mismatch.`);
      }
    }
  }
  if (isEmpty(truth.verifiedBy) || isEmpty(truth.verifiedOn)) warnings.push("verifiedBy/verifiedOn missing: treat these numbers as UNVERIFIED.");
  if (truth.pdf && result.input && baseName(truth.pdf) !== baseName(result.input)) {
    warnings.push(`Ground truth is for "${truth.pdf}" but the result is for "${result.input}".`);
  }
  const status = errors.length ? "INVALID" : isEmpty(truth.verifiedBy) || isEmpty(truth.verifiedOn) ? "UNVERIFIED" : "VERIFIED";
  return { errors, warnings, status };
}

// ---- Comparison ------------------------------------------------------------
const pagesOf = candidate => new Set([candidate.page, ...(candidate.original?.sources ?? []).map(source => source.page)]
  .filter(Number.isInteger));
const skuCompatible = (item, candidate) => item.sku === undefined || norm(item.sku) === norm(candidate.fields?.sku);

export function compare(result, truth) {
  const validation = validateTruth(truth, result);
  if (validation.errors.length) {
    const error = new Error("Invalid ground truth:\n- " + validation.errors.join("\n- "));
    error.validation = validation;
    throw error;
  }
  const labelledPages = truth.pages.filter(page => page.labelled !== false);
  const labelledSet = new Set(labelledPages.map(page => page.page));
  const expected = labelledPages.flatMap(page => page.products.map(item => ({ ...item, page: page.page })));
  const predictedAll = result.products ?? [];
  const scope = predictedAll.map((candidate, index) => ({ candidate, index, pages: pagesOf(candidate) }))
    .filter(entry => [...entry.pages].some(page => labelledSet.has(page)));

  // Pass 1: exact on normalized name + SKU, same page, one-to-one.
  const used = new Set();
  const matchOf = expected.map(item => {
    const hit = scope.find(entry => !used.has(entry.index) && entry.pages.has(item.page) &&
      norm(entry.candidate.fields?.name) === norm(item.name) && skuCompatible(item, entry.candidate));
    if (hit) used.add(hit.index);
    return hit?.candidate ?? null;
  });

  // Pass 2 (reported separately, never in the headline): same tokens in a different order.
  const nearUsed = new Set();
  const near = [];
  expected.forEach((item, at) => {
    if (matchOf[at]) return;
    const hit = scope.find(entry => !used.has(entry.index) && !nearUsed.has(entry.index) && entry.pages.has(item.page) &&
      tokenKey(entry.candidate.fields?.name) === tokenKey(item.name) && skuCompatible(item, entry.candidate));
    if (hit) {
      nearUsed.add(hit.index);
      near.push({ page: item.page, expectedName: item.name, predictedName: hit.candidate.fields?.name ?? null });
    }
  });

  const matched = matchOf.filter(Boolean).length;
  const falsePositives = scope.filter(entry => !used.has(entry.index)).map(({ candidate }) => ({
    page: candidate.page, name: candidate.fields?.name ?? null, sku: candidate.fields?.sku ?? null,
  }));
  const headline = {
    expected: expected.length, predictedInScope: scope.length, matched,
    falsePositives: falsePositives.length, falseNegatives: expected.length - matched,
    precision: rate(matched, scope.length), recall: rate(matched, expected.length),
  };

  // Per-field statuses. An unmatched expected product is incorrect for EVERY labelled field.
  const fieldNames = new Set();
  for (const item of expected) {
    if (item.name !== undefined) fieldNames.add("name");
    if (item.sku !== undefined) fieldNames.add("sku");
    if (item.price !== undefined) fieldNames.add("price");
    Object.keys(item.keyAttributes ?? {}).forEach(key => fieldNames.add(key));
  }
  const perFieldAccuracy = {};
  const fieldIssues = [];
  for (const field of fieldNames) {
    const tally = { total: 0, correct: 0, wrong: 0, missing: 0, extra: 0, unmatched: 0 };
    expected.forEach((item, at) => {
      const value = field === "name" || field === "sku" || field === "price" ? item[field] : item.keyAttributes?.[field];
      if (value === undefined) return;
      const candidate = matchOf[at];
      const status = candidate ? fieldStatus(field, value, candidate.fields?.[field]) : "unmatched";
      tally.total++;
      tally[status]++;
      if (status !== "correct") {
        fieldIssues.push({ page: item.page, product: item.name, field, status, expected: value, actual: candidate?.fields?.[field] ?? null });
      }
    });
    perFieldAccuracy[field] = { ...tally, rate: rate(tally.correct, tally.total) };
  }

  // Images: expectedImage is a filename from runs/<pdf>/images/ or "none"; undefined = not labelled.
  const imageAssets = (result.assets ?? []).filter(asset => asset.kind === "image");
  const byName = new Map(imageAssets.map(asset => [asset.name, asset]));
  const sameImage = (nameA, nameB) => {
    if (!nameA || !nameB) return false;
    if (nameA === nameB) return true;
    const shaA = byName.get(nameA)?.sha256, shaB = byName.get(nameB)?.sha256;
    return Boolean(shaA && shaB && shaA === shaB);
  };
  const image = { labelled: 0, correct: 0, correctNone: 0, wrong: 0, missing: 0, extra: 0, unmatched: 0,
    expectedWasAmongOptions: 0, details: [] };
  expected.forEach((item, at) => {
    if (item.expectedImage === undefined) return;
    image.labelled++;
    const candidate = matchOf[at];
    const wanted = item.expectedImage === "none" ? null : baseName(item.expectedImage);
    const chosen = candidate?.image ? baseName(candidate.image) : null;
    let outcome;
    if (!candidate) outcome = "unmatched";
    else if (!wanted) outcome = chosen ? "extra" : "correctNone";
    else if (!chosen) outcome = "missing";
    else outcome = sameImage(chosen, wanted) ? "correct" : "wrong";
    image[outcome]++;
    const options = (candidate?.original?.imageOptions ?? []).map(option => baseName(option.image));
    const inOptions = Boolean(wanted && options.some(option => sameImage(option, wanted)));
    if ((outcome === "wrong" || outcome === "missing") && inOptions) image.expectedWasAmongOptions++;
    if (outcome !== "correct" && outcome !== "correctNone") {
      image.details.push({ page: item.page, product: item.name, outcome, expected: item.expectedImage, chosen, expectedWasAmongOptions: inOptions });
    }
  });
  const imageMismatches = image.wrong + image.missing + image.extra + image.unmatched;
  image.mismatches = imageMismatches;
  image.mismatchRate = rate(imageMismatches, image.labelled);

  // Per page.
  const perPage = labelledPages.map(page => {
    const expectedHere = expected.filter(item => item.page === page.page);
    const matchedHere = expectedHere.filter(item => matchOf[expected.indexOf(item)]).length;
    const predictedHere = scope.filter(entry => entry.pages.has(page.page));
    const matchedPredicted = predictedHere.filter(entry => used.has(entry.index)).length;
    return {
      page: page.page, expected: expectedHere.length, predicted: predictedHere.length, matched: matchedHere,
      recall: rate(matchedHere, expectedHere.length), precision: rate(matchedPredicted, predictedHere.length),
      missed: expectedHere.filter(item => !matchOf[expected.indexOf(item)]).map(item => item.name),
      extra: predictedHere.filter(entry => !used.has(entry.index)).map(entry => entry.candidate.fields?.name ?? null),
      fieldIssues: fieldIssues.filter(issue => issue.page === page.page),
    };
  });

  // Duplicates: computed over the WHOLE extraction (no labels needed), and counting same-name
  // products across different pages.
  const named = predictedAll.filter(candidate => !isEmpty(candidate.fields?.name));
  const groups = new Map();
  for (const candidate of named) {
    const key = norm(candidate.fields.name);
    groups.set(key, [...(groups.get(key) ?? []), { page: candidate.page, sku: candidate.fields.sku ?? null }]);
  }
  const duplicateGroups = [...groups.entries()].filter(([, rows]) => rows.length > 1).map(([name, rows]) => ({
    name, count: rows.length, pages: [...new Set(rows.map(row => row.page))], skus: rows.map(row => row.sku),
    crossPage: new Set(rows.map(row => row.page)).size > 1,
  }));
  const strictKeys = named.map(candidate => `${norm(candidate.fields.name)}|${norm(candidate.fields.sku)}`);
  const duplicates = {
    note: "duplicateRate counts any candidate whose normalized name already appeared (any page, any SKU). Same-name different-SKU rows can be legitimate variants; see groups and duplicateRateNameAndSku.",
    candidatesWithName: named.length,
    duplicateRate: rate(named.length - groups.size, named.length),
    duplicateRateNameAndSku: rate(strictKeys.length - new Set(strictKeys).size, strictKeys.length),
    groups: duplicateGroups,
  };

  const widths = imageAssets.map(asset => asset.width).filter(Number.isFinite).sort((a, b) => a - b);
  const imageResolutionDistribution = {
    count: imageAssets.length,
    width: widths.length ? { min: widths[0], median: widths[Math.floor(widths.length / 2)], max: widths.at(-1) } : null,
    files: imageAssets.map(({ name, width, height, format, bytes, sha256 }) => ({ name, width: width ?? null, height: height ?? null, format: format ?? null, bytes, sha256: sha256?.slice(0, 12) ?? null })),
  };

  const typeCounts = { swatch: 0, photograph: 0, other: 0, unlabelled: 0 };
  for (const item of expected) typeCounts[IMAGE_TYPES.includes(item.imageType) ? item.imageType : "unlabelled"]++;

  return {
    schemaVersion: SCHEMA_VERSION,
    input: result.input ?? null,
    groundTruth: { pdf: truth.pdf ?? null, verifiedBy: truth.verifiedBy ?? null, verifiedOn: truth.verifiedOn ?? null,
      status: validation.status, labelledPages: [...labelledSet].sort((a, b) => a - b), pagesInPdf: result.pages ?? null,
      warnings: validation.warnings },
    headline,
    nearMatches: { note: "Same words in a different order. NOT counted in the headline numbers.", count: near.length, items: near,
      precisionIfCounted: rate(matched + near.length, scope.length), recallIfCounted: rate(matched + near.length, expected.length) },
    falsePositives,
    perPage,
    perFieldAccuracy,
    fieldIssues,
    image,
    duplicates,
    imageResolutionDistribution,
    groundTruthComposition: {
      note: "Counts of the imageType labels YOU assigned. This describes your labels, not pipeline output; the pipeline does not classify images.",
      imageTypeCounts: typeCounts,
      imageTypeShares: Object.fromEntries(Object.entries(typeCounts).map(([key, count]) => [key, rate(count, expected.length)])),
    },
    scope: "Precision/recall use only candidates and expected products on labelled pages. Candidates on unlabelled pages are excluded. A candidate merged from several pages is in scope if any of its pages is labelled.",
  };
}
