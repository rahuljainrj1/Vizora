# Issues found

Ranked by severity and downstream impact. This report lists observed defects; it does not prescribe changes.

## 1. Import deletion leaves extracted image objects behind

- **Failure:** Deleting an import removes the source PDF and page previews from `catalogue-sources`, but embedded image assets are uploaded to `product-images` and are absent from the delete RPC's returned list.
- **Repro:** Upload a PDF containing an extractable embedded JPEG/PNG; leave the candidate unapproved; delete the import; inspect its document-scoped `product-images` objects.
- **Evidence:** `source/supabase/migrations/20261204120000_catalogue_delete_import.sql:16-24` collects only `catalog_documents.file_path` and `catalogue_candidates.preview_path`. `source/scripts/catalogue-worker.mjs:61-66` puts extracted images in `product-images`. `source/app/api/catalogue/route.ts:225-234` removes returned paths only from `catalogue-sources`.
- **Severity:** Data/storage leak (orphaned data).
- **Design Studio readiness:** Indirect; orphan assets are not published products but remain in storage.

## 2. Catalogue images never become Studio-ready finishes through import/review

- **Failure:** Imported assets start `unprepared`; publish persists asset metadata without assigning a texture type. Studio filters strictly for `seamless_texture`, ready status, surface metadata and valid material metadata.
- **Repro:** Import and approve any product with an embedded image, then inspect the product in Studio's catalogue finish picker.
- **Evidence:** `source/scripts/catalogue-extractor.mjs:56-60`; `source/app/api/catalogue/route.ts:210-214,252-268`; DB asset type default `source/supabase/migrations/20261130090000_catalogue_digitisation.sql:47-50`; Studio gate `source/lib/product-assets/catalogue-materials.ts:18-30`.
- **Severity:** Degraded quality / unavailable capability.
- **Design Studio readiness:** Direct; no imported asset can meet the readiness gate through the reviewed import path.

## 3. Import deletion cleanup cannot remove image objects, and cleanup failures are partial

- **Failure:** The UI/API reports `cleanupPending` only for source-bucket removal errors; it cannot report orphan image cleanup. Worker failure cleanup is best effort and logs a message rather than retrying/escalating when removal fails.
- **Repro:** Cause object deletion to fail during import delete, then inspect status; separately fail worker cleanup and observe the job result/log.
- **Evidence:** `source/app/api/catalogue/route.ts:228-234`; `source/scripts/catalogue-worker.mjs:97-110`.
- **Severity:** Data/storage leak.
- **Design Studio readiness:** Indirect.

## 4. Repeat uploads are not deduplicated

- **Failure:** Each upload creates a new document UUID/object and enqueue; repeated identical PDFs can create duplicate review candidates and eventually duplicate products (SKU conflicts are surfaced later at review).
- **Repro:** Upload the same PDF twice and compare document/job IDs and candidate lists.
- **Evidence:** `source/app/api/catalogue/route.ts:177-183`; candidate uniqueness is per document/page/index `source/supabase/migrations/20261130090000_catalogue_digitisation.sql:69-73`.
- **Severity:** Wrong data / degraded quality.
- **Design Studio readiness:** Indirect; duplicate published products may clutter the catalogue.

## 5. Confidence scores are heuristics and penalize missing data

- **Failure:** Aggregate confidence is the minimum of identification, category, name, SKU, image and attribute scores. Missing category/image/attribute scores are zero; therefore a usable candidate lacking optional data is labelled low confidence. Scores are fixed heuristics, not measured probabilities.
- **Repro:** Extract a clear product with name and SKU but no recognized category or associated embedded image; inspect review confidence badges.
- **Evidence:** `source/scripts/catalogue-extractor.mjs:263-305`; thresholds `source/lib/catalogue/identification.mjs:40-44`.
- **Severity:** Degraded quality / review prioritization.
- **Design Studio readiness:** Indirect.

## 6. Product attributes are logged to browser console in Studio

- **Failure:** Catalogue response product names, compatible surfaces, asset metadata/type/status and URL presence are written to `console.table`.
- **Repro:** Open Design Studio catalogue finishes and inspect browser devtools console.
- **Evidence:** `source/lib/product-assets/catalogue-materials.ts:71-78`.
- **Severity:** Cosmetic / information exposure to the local browser console.
- **Design Studio readiness:** No direct impact.

## 7. Existing evaluator encodes unverified expected product results

- **Failure:** Regression evaluator has hard-coded expectations (and names its temporary checked-in PDF as a source) without an explicit provenance/owner-verification marker. Its precision/recall values are numerator/denominator strings, not rates.
- **Repro:** Run `node scripts/catalogue-evaluate.mjs` and inspect fixture declarations/output.
- **Evidence:** `source/scripts/catalogue-evaluate.mjs:14-27,65-95,163-166`.
- **Severity:** Degraded quality of evaluation evidence.
- **Design Studio readiness:** Unknown/indirect.

## 8. Tesseract installation is a runtime dependency for image-only PDFs

- **Failure:** Scanned pages require local Tesseract and English language data; absence makes OCR for that page fail.
- **Repro:** On a worker without Tesseract/eng data, upload a PDF whose page has fewer than 25 alphanumeric text-layer characters.
- **Evidence:** `source/scripts/catalogue-extractor.mjs:103-116,203-229`.
- **Severity:** Wrong/missing data for scanned catalogues.
- **Design Studio readiness:** Direct if product records/images cannot be extracted.
