# Import extraction harness

Runs the **production extractor** (`scripts/catalogue-extractor.mjs`) on PDFs you place in `./samples/`, keeps everything it produces on disk, generates a page-by-page review sheet, and scores the output against ground truth **you** write. It does not touch Supabase, read `.env*` files, or call remote services.

It measures extraction only. The upload UI, the queue/worker, storage, the review RPCs and publish are **not** exercised.

## Requirements
Run from the repository root. Node, the repo's `zod` dependency, Poppler (`pdfinfo`, `pdftotext`, `pdftoppm`, `pdfimages`, `pdftohtml`), and Tesseract with English data for scanned pages. `sharp` is optional (without it image width/height/format are `null`).

## Workflow
1. Put owner-approved PDFs in `./samples/`. Use at least one layout the parser was not built for.
2. Run: `node docs/import-audit/harness/run-extractor.mjs samples/example.pdf [--hints hints.json] [--overwrite]`
   - Output: `docs/import-audit/runs/<pdf-name>/` with `result.json`, `review.html`, `previews/`, `images/`. Nothing is deleted. `--overwrite` rewrites those files but removes nothing else.
   - `hints.json` uses the keys the upload route accepts: `brand`, `category`, `catalogueName`, `collection` (strings). Unknown keys are ignored with a warning, as in production.
3. Open `review.html`. Count the products on each page preview **before** expanding "Show extractor output" (otherwise you will tend to accept what was extracted and miss what wasn't).
4. Copy `ground-truth.template.json` and label **whole pages** (5–8 per PDF is plenty). Fill `verifiedBy` and `verifiedOn`.
5. Run: `node docs/import-audit/harness/compare.mjs <result.json> <ground-truth.json> [comparison.json]`
6. Self-test the scorer: `node docs/import-audit/harness/tests/selftest.mjs`

## Ground-truth rules
- Only list pages you labelled completely. **Unlisted pages are ignored** when scoring. A page with `"labelled": false` is also ignored.
- `"products": []` on a listed page means "I checked; there are no products here", so anything extracted there counts as a false positive.
- `name` is required. `sku`, `price`, and each `keyAttributes` entry have three states: **omitted** = not labelled (skipped); **`null`** = should be empty (an extracted value counts as `extra`); **a value** = must match. If you are unsure whether a product has a SKU, omit the key.
- `expectedImage`: a filename from `runs/<pdf>/images/`, or `"none"`, or omitted (not labelled). `imageType` (`swatch`/`photograph`/`other`) is descriptive only.
- `verified` status only means the two fields are filled in; it is self-asserted.

## What the numbers mean
- **Match**: same page, exact on normalized name + SKU (lowercase, trimmed, whitespace collapsed), one-to-one. A candidate merged from several pages counts for any of its pages.
- **Near matches** (same words, different order) are listed separately and never counted in the headline.
- **Precision/recall** use only labelled pages. **Fields**: each is `correct`, `wrong`, `missing`, `extra`, or `unmatched` (the product itself was not found, which counts as incorrect for every labelled field, including expected-null ones).
- **Price** is compared numerically after stripping currency symbols/codes and thousands separators. A dot is always a decimal point (`1.200` = 1.2), and a lone comma followed by 1–2 digits is a decimal comma.
- **Image mismatch rate** = wrong + missing + extra + unmatched, over products with an image label. The comparison also reports whether the correct image was among the page's saved options (separates "never found" from "found but not chosen"). Same bytes under different names count as the same image.
- **Duplicates** cover the whole extraction: any candidate whose normalized name already appeared, on any page, with any SKU. Same name with different SKUs can be a legitimate variant, so `duplicateRateNameAndSku` and the group list are also given.
- `groundTruthComposition` counts **your** image labels. The pipeline does not classify images, so it says nothing about extraction quality.

## Differences from production
Local run folder instead of Supabase storage; no checkpoint resume; hints parsed with the real `hintsSchema` (route.ts:177) and passed as the worker does (catalogue-worker.mjs:61); same 30-minute deadline (worker :70). Per-page "text vs OCR": observed when the page produced a candidate, otherwise **derived** from the text-layer size (the extractor does not log it).

## Files
`run-extractor.mjs`, `review-html.mjs` / `review.mjs` (regenerate a review page from a run), `compare.mjs` + `compare-lib.mjs`, `ground-truth.template.json`, `tests/selftest.mjs` (all fixtures are SYNTHETIC), `legacy/compare-legacy.mjs` (frozen old logic, used only by the self-test).
