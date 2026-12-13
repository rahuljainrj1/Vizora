# Catalogue import audit harness

The harness runs the repository's local PDF extractor and writes persistent artifacts under `docs/import-audit/runs/<pdf-name>/`: `result.json`, static `review.html`, `images/`, and `previews/`. It does not connect to Supabase, read `.env*`, call external AI/OCR services, or delete run artifacts. Poppler is required; scanned pages require Tesseract with English data. Input PDFs are restricted to `./samples/`.

## Run extraction

Optional upload hints are supplied through JSON. The keys accepted are `brand`, `category`, `catalogueName`, and `collection`. **Route mapping evidence:** `app/api/catalogue/route.ts:177-183` parses form fields through `hintsSchema`, then passes the parsed object as `options: hints` to `catalogue_enqueue`. `scripts/catalogue-extractor.mjs:152` accepts hints as its third argument; fields are consumed at lines 263-276. The harness calls the extractor directly with that hints object, matching the route-provided shape. The UI's `catalogueName` key corresponds to the extractor's internal catalogue-name hint.

```sh
node docs/import-audit/harness/run-extractor.mjs samples/vendor.pdf
node docs/import-audit/harness/run-extractor.mjs samples/vendor.pdf docs/import-audit/vendor-hints.json
```

The second argument is the optional hints JSON. Output directory uses the PDF basename without `.pdf`; use unique PDF basenames to avoid sharing a run folder. Each page record reports selected method (`pdf-text`, `local-ocr`, or unresolved/no-candidate), page issues and candidate count. The extractor may return one grouped candidate whose source evidence references multiple pages; the page count describes candidates assigned to their primary page.

Open the generated `review.html` locally. It is static and uses only relative file references; it makes no network requests.

## Ground truth and comparison

Copy `ground-truth.template.json` and label whole pages after visually inspecting the PDF. `verifiedBy` and `verifiedOn` must identify the human and date. Only listed pages are scored; all extracted candidates on other pages are excluded from precision. Each expected product requires exact name, nullable SKU, `keyAttributes`, nullable price, `expectedImage` (a filename under `images/` or `none`), and `imageType` (`swatch`, `photograph`, or `other`). Do not fill ground truth from the extraction result alone.

```sh
node docs/import-audit/harness/compare.mjs \
  docs/import-audit/runs/vendor/result.json \
  docs/import-audit/vendor-ground-truth.json \
  docs/import-audit/runs/vendor/comparison.json
```

The headline product match is normalized exact name plus SKU. Token-sorted name near matches are reported separately, never counted as hits. Per-page results include recall, precision and per-field correct/missing/wrong/extra status. An unmatched expected row is incorrect for every expected field, including fields expected to be null. `expectedImage: "none"` only matches no candidate image; absent expected image is skipped. Prices are compared numerically after removing currency signs and thousands separators. Duplicate rate groups same normalized product names even across labelled pages. Image type composition, if calculated later, is ground-truth composition only; the pipeline does not classify image types.

## Synthetic self-test

Run `node --test docs/import-audit/harness/self-test.mjs`. Fixtures are labelled **SYNTHETIC** and test the comparison behavior only; they are not PDFs or pipeline results.
