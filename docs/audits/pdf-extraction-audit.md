# Vizora PDF catalogue extraction audit

14 December 2026 · Working tree based on `306674b`, including pre-existing uncommitted changes, particularly in `lib/supabase/data.ts`. Audit only.

## 1. Executive summary

**Vision-assisted extraction is integrated and locally benchmarked, with production quality still unproven.** The prior geometry baseline found 18/18 tile names and images but missed structured codes and attributes, and emitted seven incorrectly named records from 36 swatches. The new compact Qwen3-VL 2B benchmark matched 18/18 tile records and 36/36 swatches, including manually annotated fields and image locations. The railing sample matched its single product. The kitchen benchmark produced 46 candidates for 77 annotated identities, with 42 matches. See §11 for metric definitions and limits.

The most consequential failure happens before review. An image-count heuristic selects a short caption, discards repeated names and suppresses alternative parsers. Missing products leave no review row. A separate image matcher can give a heading a high-confidence photograph. Review protects against automatic publication, but a nonblank name can pass even when the record is wrong. Reimport updates can also discard reviewed variant changes.

**Evidence boundary.** Measured means local PDF processing or test output. Code findings describe the working tree and ordered migrations. Deployed schema, permissions, hosting limits, actual worker availability, browser behavior, database transactions under load and customer outcomes are **UNVERIFIED**. No Supabase connection, live upload, external model, production data or configuration change. Section 11 defines denominators.

## 2. Implemented vision architecture

```mermaid
flowchart TD
 U[UploadDialog] --> A[POST /api/catalogue]
 A --> S[(Private catalogue-sources)]
 A --> E[catalogue_enqueue]
 E --> J[(catalog_documents and ingestion_jobs)]
 J --> C[catalogue_claim]
 C --> W[One vision worker loop]
 S --> W
 W --> D[Local temp PDF and fingerprint]
 D --> P[Sequential page renderer]
 P --> X[Poppler geometry, text, embedded image metadata]
 X --> O[Tesseract supporting OCR when sparse or image-heavy]
 X --> Q[Aligned grid proposals and text hints]
 O --> Q
 Q --> V[Loopback Ollama Qwen3-VL structured JSON]
 V --> R[Zod validation and page-local evidence checks]
 R --> I[Ambiguous region abstention and image crop generation]
 I --> B[(Private product-images and thumbnails)]
 I --> K[Page checkpoint, lease heartbeat, progress]
 K --> J
 R --> M[Cross-page reconciliation and completeness report]
 M --> F[catalogue_finish_review]
 F --> N[(catalogue_candidates and extraction_report)]
 N --> H[ReviewDialog, preview, evidence and highlighted source region]
 H --> Z[Existing save, revise, reject and approve actions]
 Z --> Y[catalogue_publish_review]
 Y --> DB[(products, categories, product_images, product_options)]
 DB --> L[Existing library, catalogue and customer selection flows]
 W -->|Local model unavailable or fatal error| J
```

The worker now defaults to a loopback Ollama vision runtime and refuses a missing or text-only model. `CATALOGUE_ENGINE=geometry` selects the legacy path. Compact benchmark mode supplements vision with aligned Poppler text and grid proposals. The detailed vision schema and compact triage mode are both in `lib/catalogue/vision/runtime.mjs`.

## 3. Execution trace and source key

References below use these exact repository paths. SQL names refer to functions in schema `public`. Later definitions supersede earlier ones.

|Key|Path|
|---|---|
|API|`app/api/catalogue/route.ts`|
|W|`scripts/catalogue-worker.mjs`|
|Vision runtime|`lib/catalogue/vision/runtime.mjs`|
|Page preparation|`lib/catalogue/vision/page.mjs`|
|Candidate and evidence building|`lib/catalogue/vision/records.mjs`|
|Image processing|`lib/catalogue/vision/media.mjs`|
|Vision orchestration|`lib/catalogue/vision/engine.mjs`|
|E|`scripts/catalogue-extractor.mjs`|
|M|`lib/catalogue/model.mjs`|
|I|`lib/catalogue/identification.mjs`|
|G|`lib/catalogue/layout/geometry.mjs`|
|P|`lib/catalogue/layout/page-classifier.mjs`|
|C|`lib/catalogue/layout/cell-grouping.mjs`|
|D|`supabase/migrations/20261130090000_catalogue_digitisation.sql`|
|K|`supabase/migrations/20261203120000_catalogue_review_and_checkpoints.sql`|
|R|`supabase/migrations/20261205063357_catalogue_production_review.sql`|
|UI|`components/catalogue/catalogue-workspace.tsx`|
|Review|`components/catalogue/review-dialog.tsx`|
|Data|`lib/supabase/data.ts`|

|Stage and caller|Input → output and dependencies|Execution, writes and failure behavior|
|---|---|---|
|1. `app/(workspace)/catalogue/page.tsx` → UI CatalogueWorkspace → `components/catalogue/upload-dialog.tsx` UploadDialog.add/send|FileList → checked entries → multipart file plus shared hints. M pdfError checks extension, MIME and length.|Synchronous checks, sequential async XHR, byte progress, abort and per-file errors. 201 returns jobId. No worker wait.|
|2. API POST → upload → readUpload|Owner context via `lib/supabase/auth.ts` requireVendor/resolveWorkspace. Reader bounds actual body and declared length to file limit + 64 KiB, buffers and reparses FormData. M pdfError accepts .pdf with PDF, octet-stream or empty MIME, 1–20,971,520 bytes. Checks first five bytes %PDF-, parses hintsSchema.|Awaited within request. Invalid body/file yields 413/422 or route error. Header check cannot prove readability. UUID → private vendor/document/original.pdf → D catalogue_enqueue inserts document and queued job atomically. On RPC error removes object only after confirmed document absence.|
|3. W consume → D catalogue_claim → W run|Service client polls for job row with document_id, vendor_id, lease and checkpoint. Reads matching document.file_path and hints. Downloads blob → buffer → private temp input.pdf.|Async separate process via package.json catalogue:worker. Claim expires stale work, locks oldest queued row SKIP LOCKED. Idle delay 2 s, loop errors 5 s. Download/storage retry below.|
|4. W run → E extractPdf/poppler/catalogueSections|Local path, work directory, hints, callbacks and options → pdfinfo count, pdftotext -layout split on form feeds, section map using contents in first five pages.|Async child processes, synchronous JS rules. Reject invalid count or detected single-page viewer printout. Whole-text failure falls back per page, losing global section and neighbor context. No database read here.|
|5. E extractPdf → G extractGeometry → P classifyPage → C groupCells|Checkpoint with preview restores candidates directly. Otherwise pdftoppm JPEG preview, pdftotext -bbox-layout words/lines, pdfinfo rotation, pdftohtml XML images → rule type → possible named cells.|Async I/O then synchronous classification. Preview failure logged separately. Geometry exception reaches page catch before ordinary text/OCR. Grid rejections only available via optional layout debug callback.|
|6. E extractPdf → M extractPage/parsePage → I technicalSheet/technicalAccessories → sections → E readScannedPage|If no named grid match, try labels, tables, code/title, slab or brochure rules, then sheet/continuation and contents. Only unmatched pages with fewer than 25 Unicode letters/digits enter OCR. OCR retries M then I railingSheet/railingHeader or captionedAccessories and optionally a left column.|Sync parsing, async raster/OCR. Returns fields and evidence. Zero matches alone raises no issue. Page exceptions record text or OCR issue and processing continues.|
|7. E matchedImages → W run persist callback|Text matches → asset files, assigned map and page options. Preview → catalogue-sources, embedded assets → product-images under vendor/document/lease/name.|Awaited uploads with upsert. Individual errors can leave candidate without image. No product rows.|
|8. E extractPdf → M fieldsSchema → I classifyProduct/confidenceBand|Raw fields → sanitized original, editable fields, scores, evidence, sources, layout, imageOptions. Candidate contains page, ordinal, preview, image, asset, fields, original.|Sync. Invalid keys reported and removed before reparsing. W savePage calls K catalogue_checkpoint on clean pages, otherwise progress update. Both renew lease. Lost lease aborts.|
|9. I groupRepeatedProducts → groupProductVariants → W run|In-memory candidates → grouped candidates plus previews, pages and issues → R catalogue_finish_review → D catalogue_finish.|One awaited RPC, candidate JSON expanded into rows, document page count/previews and job updated. Fatal catch attempts failed status and cleanup. No products at extraction time.|
|10. API GET jobs/review/page → UI useCatalogue and Review ReviewDialog|Tenant-filtered rows, signed URLs via `lib/supabase/server.ts` signStorageObjects, R catalogue_review_conflicts → paged review DTOs.|Async queries. API POST save/replaceImage/sourceImage or K catalogue_revise mutates reviews. Errors through checked/parseRouteError, stale saves return 409.|
|11. Review commit or UI act → API POST approve|IDs, optional version and update target → R catalogue_publish_review → R catalogue_decide for creation, K catalogue_product_details trigger, or direct update branch.|Awaited SQL transaction returns approved/skipped. Conflicts can skip or return 409. Rejection uses catalogue_decide directly.|
|12. Library → customer|API GET products and `app/api/catalogue/active/route.ts` GET → `lib/catalogue/service.ts` catalogueProducts. `app/api/catalogs/route.ts` POST → Data saveCatalog stores product_order. `app/api/catalog-sessions/route.ts` POST → createCatalogSession. Data createCustomerSession → createVendorSession stores session_products.|Separate async actions with vendor row checks. Data getSessionBundle/getCollaborativeSessionBundle → getSharedProducts loads selected rows and images. Approval alone creates no shared catalogue or session.|

## 4. PDF format compatibility

Support applies to structured products with usable images. No whole class demonstrated full support. Specific unsupported subfeatures and unknown tests are distinguished below.

|Format|Support|Evidence and limit|
|---|---|---|
|Selectable text|Partially supported|M parsePage reads single-line English labels, repeated name/SKU starts another record. Wrapped lines disappear, intervening labels can attach a distant SKU to the wrong product.|
|Scans|Partially supported|E readScannedPage, generated English scan tests. General OCR image association unsupported. Low resolution and rotated accuracy UNVERIFIED.|
|Image-heavy|Partially supported|Embedded raster assets possible. Uncaptioned items, vectors and flattened spreads lack a general segmentation path.|
|Multi-column|Partially supported|Layout spaces and grid proximity help. No general column flow reconstruction. G assigns words to first vertically compatible line irrespective of X, though line text itself comes from XML.|
|Grids|Partially supported|Tile names succeeded, two-line swatches failed. C compares names alone for duplicates.|
|Technical sheet|Partially supported|I technicalSheet needs title separator, recognized type, features and bullets. Only specific next-page part-number/length tables, clips and railing patterns supported. General multi-page descriptions unsupported.|
|Multiple products|Partially supported|Repeated labels, table rows, grid cells and select accessory captions. One successful strategy can hide other products.|
|Tables|Partially supported|M requires both name and code headers separated by whitespace. Aligned slicing can recover blanks. A bad row can terminate subsequent extraction. Dimensions remain strings.|
|Mixed layout|Partially supported|No text/OCR fusion. Repeated header/footer alone can suppress OCR. Contents and reference filters are selective. No general running-header subtraction.|
|Large|Partially supported|43 pages exercised. 100 and 300 UNVERIFIED, 500 unsupported. See §9.|

G records rotation but C and E do not explicitly reconcile rotated coordinate frames. Poppler may handle intrinsic rotation. Arbitrarily rotated scans remain UNVERIFIED. Unicode values may survive but multilingual label parsing and multilingual OCR are unsupported as general capabilities. Different units are retained inconsistently. Cross-page conflicts and variants are discussed in §8.

## 5. Product field matrix

M fieldLabels/fieldsSchema, E extractPdf, Review ReviewDialog, API POST save, R catalogue_decide/catalogue_publish_review and K catalogue_product_details define the contract. Base tables in `supabase/schema.sql` require migrations D, K and R, particularly R dropping SKU NOT NULL. **A** means products.catalogue_attributes JSONB under the indicated key. Other simple column names belong to products. All supported text fields start in candidate fields JSONB, with parsed evidence in original.

**T** means optional, manually editable during review, string only, trimmed, blank → null, maximum 500 characters. **L** has the same behavior with 8,000 characters. Both default to null on absence in a new record unless specified. Label/table means a matching English key or alias in M, subject to parser precedence. No implicit numeric, unit or fact validation. Missing values on target updates usually retain previous data.

|Field|New product storage|Extraction and normalization|Validation, correction and missing behavior|
|---|---|---|---|
|Name|name|Labels, table, heading, cell, sheet, OCR|T, required for confirmation/publication. SKU-only candidate waits for correction.|
|SKU/code|sku|SKU, product/item/order code, model number, grid token or OCR. Bare Code unsupported by label map.|T, tenant uniqueness on trimmed lowercase when supplied. Null allowed on import.|
|Brand|brand|Label, supplier alias, railing rule or upload hint|T, hint fills missing|
|Manufacturer|manufacturer|Label/table|T, separate from brand|
|Category|category_id → categories|Canonical alias or taxonomy inference. Unrecognized can become null. Upload category is suggestion only.|T, ordinary save checks canonical or existing root, batch checks canonical. SQL can create roots. Missing uncategorized.|
|Subcategory|A.subcategory and subcategory_id|Label or classifier. Explicit canonical parent yields null child even if supplied.|T, free text, child created on insert with parent. Update caveat §8.|
|Description|description|Single-line label/table or sheet intro|L, no general paragraph reconstruction|
|Image|product_images.storage_path and asset_metadata|E matchedImages or manual choice|Optional, replace/select/remove, no semantic check. Absent means no image row.|
|Source PDF|source_document_id → catalog_documents.file_path|Upload identity, never text-derived|Mandatory on candidate, tenant FK, read-only. Import deletion clears product FK.|
|Page|source_page_number and A.importEvidence|One-based page and source list|Required positive candidate page, read-only. First page primary for grouped rows.|
|Dimensions|A.dimensions|Label/table or slab Size. Slab corrects some O/0 errors.|T, shape score and unit warning only|
|Length|A.length|Label/table, continuation may instead be variant text|T, no conversion|
|Width|A.width|Label/table|T, no conversion|
|Height|A.height|Label/table|T, no conversion|
|Thickness|A.thickness|Label/table or slab metric check|T, no general range check|
|Material|material_type|Label, material type, bullet, slab type, railing|T, missing warning|
|Finish|finish_color|Label, bullet, surface or sheet. Grouping can move it to options.|T, separate from colour|
|Colour|A.colour|Colour/color label or table, can move to options|T, no palette mapping|
|Texture|A.texture|Text label/table only|T, no texture generated|
|Collection/series|collection|Collection label or hint, no general Series alias|T, hint fills missing|
|Variants|A.variants and product_options|Label, ordering table or model grouping. Newlines split options, optional SKU before pipe.|L, distinct label/code pairs, blank labels skipped, missing gives no options. Editable, no option image binding on import.|
|Price|A.price|Label/table, supported amounts remove grouping commas. MRP grid missed.|T, ambiguous strings retained, optional, no zero default|
|Currency|A.currency|Label or INR/USD/EUR/GBP and ₹/€/£ price parsing|T, explicit value wins, missing warning with price|
|Measurement unit|A.unit|Label/table. No general split from size.|T, no conversion|
|Price unit|A.pricingUnit|Pricing unit/price unit or supported per/slash piece, pc, each, sqft, sqm, running/linear foot forms|T, spelling retained, warning with price|
|Availability|No defined import field|Unsupported. Product status controls publication, not stock.|No structured validator or editor. Omitted, can record as prose.|
|Model, product type|A.model, A.productType|Labels, technical title or rules including default finish option|T, inferred type possible|
|Tags|A.tags and tags array|Label or material/finish/colour join, trimmed distinct array on insert|T, generated text capped at 500, empty array default|
|Pattern, appearance|A.pattern, A.appearance|Labels, random pattern slab rule, surface appearance alias|T|
|Specifications|A.specifications|Label, technical bullet block, railing specs|L, unstructured|

**Loss accounting.** A swatch without a published price is an appropriate null. Printed tile prices are extraction misses. Oversize strings fail Zod, enter failedFields and lose their structured value while evidence can remain. SF as a name is an incorrect extraction that passes validation. A source subcategory overwritten by classification is lost before SQL. Reviewed variants excluded from target updates are a persistence loss. JSON fields omitted by the public projection are a presentation limitation. An ordinary null cannot distinguish all these cases. M missing-value sentinels apply to selected parsing paths only.

## 6. Product-image association

1. G extractGeometry reads positioned XML, C groupCells removes repeated src/placement and boxes under 24 points per side, then ranks lines below or beside by overlap, gap and distance. One nearest line plus a possible code is kept. Section and prose filters are limited. Identical normalized names are dropped within a page regardless of SKU.
2. **The cell's image is not carried into assignment.** E matchedImages runs pdfimages -list and pdftohtml again. It declines pages with no image rows, over 150 rows, any object over 12 MP or over 24 MP combined. JPEG/PNG assets need both displayed dimensions ≥45 and area under 60% of page. This second pass cannot protect the first geometry decode.
3. Text anchors are exact or colon-suffix matches on name, SKU or selected combinations including adjacent font runs. Vertical overlap in X with gap up to min(65, 9% page height), or a nearby image to the right, determines rank. Alternative or competing distances within the 8-point margin suppress assignment. A lone nontechnical match has assignment cleared. OCR bypasses this entire pass.
4. Up to 24 unique paths per page are persisted, assigned first. Every candidate receives all saved page choices. A selected automatic match gets fixed 0.87, high at default 0.85. A change to thresholds can suppress the primary without removing options. There is no calibrated probability, semantic image check, logo detector, content hash or minimum native pixel quality gate. Distinct placements of identical bytes and manual reuse remain possible.
5. The 1,100-scale page JPEG is a reference. There is no general product crop, mask composition check or scan segmentation. OCR crops are text aids. R catalogue_publish_review discards legacy source_page_fallback. Customer-facing resolution, color fidelity and clipping are **UNVERIFIED**. Stored layout provenance uses first label bbox for many fields or null, not a durable image rectangle or field-by-field source location.
6. **Observed false association at the record level.** Kitchen p3 BENEFICIAL and p4 DESIGN AND both received JPEGs. These are headings, so an apparently complete illustrated row can be invalid even if geometric proximity is correct. Wrong-photo frequency among genuine products is UNVERIFIED. A nearby logo with a unique qualifying anchor could outrank the real illustration. Tile placement verification is in §11.
7. Checkpoints retain old lease paths. I groupRepeatedProducts can inherit another page's image. I groupProductVariants removes primary image and retains choices. K catalogue_revise merge may inherit a low-confidence image and appends sources, without unioning every secondary image option. Split starts without a primary. API sourceImage selects up to eight choices, first primary. R target update demotes previous primary only when a replacement exists. Removing a candidate image does not remove an existing product image.

## 7. AI, prompts and evidence

**No LLM call on the traced import path.** W run calls E extractPdf with default geometry. `lib/catalogue/layout/local-model.mjs` createLocalModel returns unavailable/null, and verbatimOnPage is a helper with a unit test, not an extraction gate. Neither `app/api/products/[id]/ai-enrich/route.ts` nor `supabase/functions/product-image-ai/index.ts` is called by these steps. No model receives text, OCR, page render or crop. Prompt, model context, page batching for inference, token budget, model JSON repair, model timeout, rate-limit retries and inference charges are inapplicable. Local CPU, object storage and network costs remain. JSON comes from JS objects checked by Zod and SQL, with no model schema enforcement.

Evidence is local to page text and geometry except contents, narrow next-page rules and post-grouping. Tesseract sees grayscale PNGs. Rules can still introduce unsupported claims. C sets finish option even for prose, numeric captions can become SKUs, I technicalAccessories assigns Drawer clip, classification and hints supply missing values, and variant grouping combines inferred families. Prices, descriptions, materials and sizes generally come from text but can be attached to the wrong row, misread or normalized incorrectly. No general check proves each value belongs to that SKU. E labels many derived and OCR values text-layer. Scores are heuristics (text 0.90, OCR 0.65, minimum across identification/category/name/SKU/image/attributes, default bands 0.60/0.85). Missing optional data depresses confidence. Scores can remain stale after grouping or staff edits. Preserve null for unknowns and identify suggested values separately.

## 8. Database integrity

- **Isolation by design.** `supabase/migrations/20261128052329_vendor_isolation.sql` adds composite tenant references and restrictive policies, superseding earlier option permissions in `supabase/migrations/20260529001000_product_options.sql`. D enables server-only RLS for documents/jobs/candidates, private sources and path checks. R restricts review RPCs to service role. API requireVendor, scoped filters, source prefix checks and signed links matter because the privileged client bypasses RLS. Effective grants, bucket configuration and cross-tenant runtime tests **UNVERIFIED**.
- **Transactions.** D catalogue_enqueue creates one job per document. D catalogue_finish inserts pending rows keyed by document/page/index with ON CONFLICT DO NOTHING. It never updates a conflicting row. R catalogue_finish_review locks a live token and wraps finish and previews/issues in the same transaction. No partially visible page-by-page products. K catalogue_clear_checkpoint clears on review/completion. R restores the previous checkpoint on empty output with issues. Storage writes are outside SQL.
- **Status semantics.** Nonempty output goes to review_required even with errors. Empty with issues becomes failed, empty without issues becomes completed with a message. Progress 100 and completed_at can precede review. Completion after final rejection or publication does not certify coverage. API retry conditionally requeues failed or completed zero-candidate jobs, excluding partial reviews and completed imports with any candidate, even rejected. Same-job retry should not duplicate approved products through this route. No automatic page repair.
- **Identity.** I groupRepeatedProducts requires another page, normalized SKU and matching normalized name with no conflicting populated fields. No SKU means no merge. Grouping normalizes NFKC and whitespace more than SQL. I groupProductVariants requires shared model, name, unique SKU and distinct colour/finish combinations with other fields equal. Parent loses SKU, colour and finish. R conflicts uses vendor + lowercase trimmed product SKU and open candidates, with advisory name/brand warnings. R unique index allows multiple nulls. Option SKU is outside this guard. Different suppliers sharing codes conflict within a vendor. Uploading identical bytes generates new IDs. Reapproving SKU-less products or variant families can duplicate them.
- **Publication.** R catalogue_publish_review serializes by vendor and locks rows. Active IDs count as approved again without reinsertion. A current reviewed timestamp and name are required. Single-target update requires matching SKU conflict and version. Batch skips ineligible/conflicting rows, handles unique violations per subtransaction and can commit a subset. Other unhandled SQL errors roll back that RPC. Earlier image and save requests remain committed. R catalogue_decide alone lacks the reviewed timestamp check, but the public API routes approval through the wrapper.
- **Update drift.** R target branch strips variants and does not sync product_options. K catalogue_product_details returns early on update, clearing subcategory on parent change and otherwise leaving relational child/tags stale. Incoming non-null JSON can disagree with relations. Null fields preserve old values. Source pointer moves, importEvidence appends sources excluding image paths. A separate manual edit via Data syncProductOptions deletes then inserts in different requests, risking loss if insertion fails.
- **Retention.** R catalogue_delete_import supersedes `supabase/migrations/20261204120000_catalogue_delete_import.sql`. It cascades jobs and candidates, clears product source FK and returns source paths only. Published image references should survive, but unused alternatives and replaced uploads have no equivalent sweep here. The original PDF can disappear while page numbers and evidence remain. API reports cleanupPending on source removal failure. External cleanup **UNVERIFIED**.

## 9. Performance and reliability

|Constraint|Observed implementation and consequence|
|---|---|
|Input and storage|M maxPdfBytes, D bucket and API upload cap at 20 MiB before parsing. API replaceImage accepts JPEG/PNG/WebP signatures up to 5 MiB. Actual proxy limits, product bucket quotas and per-tenant capacity UNVERIFIED.|
|Work limits|E extractPdf allows 1–300 pages and ≤2,000 candidates before grouping. W run sets 30 minutes checked between pages. Final page and completion can overrun. Two W consume loops per process, pages serial within each job. No tenant fairness control beyond queue order.|
|CPU and memory|E poppler 60 s per invocation, 12 MiB stdout/stderr buffers. G run 60 s, 64 MiB, file output separate. E readScannedPage renders grayscale scale-to 2800, Tesseract eng PSM 11 with one OpenMP thread, 45 s and 1 MiB output. Can rerender header PSM 7 or width 1150 column. No general deskew or language selection. Child processes, buffered PDF, page text, all candidates, repeated option arrays and final JSON coexist. Peak CPU/RSS, OCR-only duration and temp disk peak UNVERIFIED.|
|I/O and leases|W fetch timeout 45 s. retryStorage allows three attempts on returned 429, 5xx or StorageUnknownError with 0.5/1 s backoff. Thrown errors bypass that loop. No equivalent explicit generic RPC retry. D claim lease 5 min, renewed after pages, no independent heartbeat. Many sequential assets or slow OCR may exceed lease. Next claim marks expired work failed.|
|Resume and cleanup|W hashes bytes + version 3 + hints + thresholds. Same signature restores clean pages with previews, even zero-match pages. No engine/binary fingerprint. Skipped pages bypass progress. E removes previews/OCR and layout files, bbox files remain until W finally removes work directory. Hard stops can leave files. Failure cleanup protects checkpoint paths and removes tracked others in batches of 100 only after successful failed-state write. Expired lease can prevent cleanup.|
|Visibility|W logs issue reasons and errors to console. Stored issues retain page/ordinal/step, general message separately. Timing and layout callbacks unused by W. UI useCatalogue polls jobs/metrics every 4 s, `components/catalogue/import-notifications.tsx` handles background notifications. E reports floor percentage capped at 99, SQL sets 100. Upload can be aborted. No running-job cancel action. Signals stop future claims after current work. External monitoring UNVERIFIED.|

**Feasibility, arithmetic only.** A single attempt within 1,800 s budgets less than 18 s/page for 100 pages, 15 for 120 and 6 for 300 after allowing for initial work. Clean checkpoints can spread work over attempts. A 300-page file averaging seven candidates per page exceeds the raw cap. 100 and 120 are plausible for small, clean text PDFs but untested with remote writes. 300 is conditional and high risk for scans or dense grids. 500 fails the page check even if compressed. No measured production throughput follows from these budgets.

## 10. Human review

`components/catalog/catalog-library.tsx` CatalogLibrary links to PDF imports. CataloguePage and UI CatalogueWorkspace select documents or review via query parameters. Owners see candidates only after finish, before publication. API GET separates drafts, unconfirmed pending, ready, active and rejected. Search name/SKU, document and category filters, priority order and duplicate hints help triage. UI DocumentDetails lists issue steps. Silent omissions and wrongly accepted text get no specific failure marker.

ReviewDialog shows evidence, source links, selected and additional images, options, duplicate warnings and editable fieldLabels. `components/catalogue/source-page-preview.tsx` SourcePagePreview requests pages and links to original PDF #page. Preview loss need not remove original access once page count exists. Staff can replace, remove, select, save draft, confirm, approve, update matching product, split, merge, reject, mark duplicate, ignore or skip page. Skip page rejects other open rows sharing the source page. Confirmation does not require an image, price, SKU or correction of warnings.

API saves use updated_at checks and K revisions lock the primary. R catalogue_reset_review invalidates older confirmations. Image upload/selection, save and approval are separate commits. Stale reject, batch category and secondary merge IDs have no corresponding per-row version requirement. Batch category clears subcategory and confirmation. Bulk approval acts on ready named conflict-free selections. No general bulk field or image repair. For 100 candidates at 24 per page, at least five result pages and 100 individual confirmations or direct approvals are needed. Actual staff time **UNVERIFIED**. Missing rows require manual reconciliation, splitting or separate creation. Data saveProduct requires SKU for new manual products, unlike import approval. A low-effort review of the measured error patterns is unlikely.

## 11. Tests and measured metrics

Local Node v24.1.0, Poppler pdftotext 26.02.0, Tesseract 5.5.1. No worker credentials used. Direct runs used E extractPdf on absolute local paths with fresh temporary directories, empty hints, default geometry, persist returning asset names and counting bytes, no-op progress, clean-page and timing callbacks. Wall clock around extraction, one run per file, some overlap with tests. No network, lease or database latency. Raw and grouped counts matched for all three. Figures are fixture-specific.

|Path|Pages|Candidates|With SKU|With primary|Issues|Elapsed|Page callback min–max|Persist calls / bytes|
|---|---:|---:|---:|---:|---:|---:|---:|---:|
|`samples/02_tile-catalogue_grid.pdf`|3|18|0|18|0|1.661 s|402–549 ms|21 / 1,077,928|
|`samples/05_decor-swatch-sheet.pdf`|3|7|7|0|0|1.379 s|383–443 ms|39 / 951,091|
|`samples/kitchenbook-2.pdf`|43|80|4|26|0|48.742 s|275–15,789 ms|161 / 5,704,817|

Ground truth for the two small grids was read from pdftotext -layout, six tile entries or twelve swatches per page. Match once per page by exact product title, or unique printed numeric decor identifier for swatches. Numeric prefix and two-letter suffix are scored separately in interpretation because manufacturer SKU semantics are UNVERIFIED. No unprinted prices penalized.

|Metric|Tiles|Swatches|
|---|---|---|
|Detection by identifiable entry|18/18|7/36 by numeric identifier, 0/36 by correct name|
|Precision|18/18|7/7 by identifier, 0/7 by correct name|
|SKU/code|0/18 printed codes|7/36 numeric prefixes, 0/36 complete two-token labels in SKU. Whether suffix belongs in SKU UNVERIFIED.|
|Exact name|18/18|0/36, all seven returned names wrong|
|Structured specifications|0/18 dimensions and 0/18 finish, despite title containing size/finish|No separate labeled dimensional ground truth|
|Price|0/18 printed MRP amounts|No published price observed, excluded|
|Correct image / extracted|18/18 by placement|0/7 assigned, all missing|
|Duplicate output by entry ID|0/18 using unique titles|0/7 using numeric codes|

Tile follow-up retained callback bytes in memory, reran G extractGeometry, sorted embedded placements top-to-bottom then left-to-right, checked exact title box directly below each at same left edge and compared selected bytes with that placement's file. All 18 matched. This checks the PDF association using the same Poppler backend, not independent manufacturer verification or print quality. Swatch p1 shows 1012 SF above Natural Oak. C uses SF as name, then rejects another SF even with a different code. The 36 swatch assets plus three previews were available to persist despite the missing records.

Kitchen output spans 23 pages. Page 4 includes a sentence fragment about a board factory, p22 includes 114 cm, and p32 prints a horizontal sequence 983, 144, 188, 248, 384 that became adjacent SKU/name pairs. These four returned codes lack demonstrated SKU semantics. Repeated titles alone do not establish duplicate products. Full kitchen ground truth, precision, recall, duplicate and image accuracy **UNVERIFIED**. All 105 outputs across the three samples were low confidence and pdf-text. Zero fatal calls out of three is **not** a job failure rate. End-to-end failed jobs / total, production accuracy and storage persistence **UNVERIFIED**.

**Repository tests actually run**

- `node --test tests/catalogue*.test.mjs` ran `tests/catalogue.test.mjs` and `tests/catalogue-layout.test.mjs`. 19/20 passed in 32.150 s. Failure at catalogue.test.mjs:99 expected one row, got three. Direct rerun of `tmp/pdfs/vizora-catalog-sample.pdf` showed page 3 classified product-grid, returning STONE VENEER OVER, Golden Oakwood and Pearl White, all without SKU, instead of printed RAIL-01 / FLUTED STONE RAILING. Resume, oversize field, preview failure and generated OCR cases passed.
- `node scripts/catalogue-evaluate.mjs` exited 1. Its score function matches name and page, preferring matching SKU. Text precision 7/13, recall 7/9, category 7/9, SKU checks 7/9, attributes 6/7, commercial 6/6, image checks 2/3, duplicate assertions 3/3, injected preview failure 1/1 and corrupt rejection 1/1. Text includes the railing sample twice, once with injected failure. Generated scan precision and recall 2/2, category and SKU checks 2/2, attributes 4/4, commercial 3/3, images 2/2 **expected null**. SKU checks also include null expectations. Zero unexpected thrown failures in either group. These checks cannot stand in for available-SKU accuracy or positive scan matches.
- No supplier argument, external baseline, `tests/catalogue.database.sql` or `tests/catalogue.e2e.spec.ts` execution. Those require additional fixtures or verified isolated infrastructure. No 100/300-page load, tenant race, interrupted storage or browser test results claimed.

## 12. Prioritized issue register

Source keys expand to exact paths in §3. Reproductions marked code are predicted from control flow, not executed against a database. Complexity is an engineering estimate.

|ID / severity|Problem and evidence|Reproduce and impact|Recommended change|Size|
|---|---|---|---|---|
|01 P0|C groupCells uses nearest line and de-duplicates by name alone. E extractPdf accepts partial grids.|Measured swatches, 29 entries disappear and seven code suffixes become names. Owner cannot review missing rows.|Keep multiline cells, discriminate by code and placement, surface rejected cells and reconcile counts.|Large|
|02 P0|P classifyPage image counts and E extractPdf suppress stronger text rules after any named cell. C ignores ordinary secondary attributes.|Measured railing replaced by fragments, tiles lose all codes, sizes, finishes and prices. Kitchen p32 numbers become identities.|Compare grid and text evidence per region, retain structured lines and flag conflicting identities before confirmation.|Large|
|03 P0|E matchedImages independently reanchors a potentially false name, assigns 0.87 without content verification. Review commit only gates on name for ordinary confirmation.|Measured kitchen pp3–4 illustrated headings. A decorative asset next to a real title could also pass. Incorrect visual selections possible.|Carry cell asset and coordinates, exclude non-product regions, abstain on disagreement and require explicit uncertain-image review.|Large|
|04 P1|E extractPdf OCR gate and readScannedPage omit scan image assignment.|Code, add a long selectable footer to an otherwise raster page. OCR can be skipped. Pure scan matches still lack product photos.|Check coverage per region, recover cropped images with source boxes and retain OCR evidence.|Large|
|05 P1|E extractPdf catches geometry errors at page scope. R catalogue_finish_review and API POST retry strand partial results.|Code, fail pdftohtml on one readable page while another succeeds. Partial review has no retry path.|Fall back to plain text, track per-page completeness and allow targeted retry preserving edits.|Medium|
|06 P1|R catalogue_publish_review target excludes variants. K catalogue_product_details does not synchronize edited child/tags.|Code, update same SKU with revised options and child. Old selections survive despite confirmation.|Transactional option/child/tag diff, explicit preserve/clear semantics, verify reread.|Medium|
|07 P1|API upload fresh UUID, I groupRepeatedProducts/groupProductVariants and R catalogue_review_conflicts omit null-SKU and option identity protection.|Code, submit same unbranded SKU-less sheet twice and approve both. Duplicate active records possible.|Tenant-scoped upload idempotency and source/option comparison with explicit override.|Medium|
|08 P1|W run renews only at page boundaries. D catalogue_claim fails expired leases.|Code, exceed five minutes inside asset uploads. State write and cleanup can fail, retry repeats work.|Independent fenced renewal, abort stale work, test slow storage and recovery.|Medium|
|09 P1|Data getSharedProducts omits catalogue_attributes and options, lacks active predicate.|Code, share variant product and then archive it. Projection lacks options/specs and selected ID can remain visible. Intended archive policy UNVERIFIED.|Define shareable fields and archive semantics, test customer projection and availability.|Medium|
|10 P1|M fieldsSchema accepts arbitrary price/measurement strings. E extractPdf overwrites explicit subcategory and misattributes derived evidence.|Code, supply canonical Hardware with explicit child or ambiguous price. Child can vanish and price survives as untyped text.|Preserve source value, separate suggestion, normalized value and review status. Validate units and consistency.|Medium|
|11 P1|R catalogue_decide/batch_category and K catalogue_revise do not version every affected row.|Code, second reviewer saves then first skips page or merges stale secondary. Fresh work can be rejected.|Compare versions for affected rows and preview page-wide effects.|Medium|
|12 P1|G extractGeometry decodes before E matchedImages limits. W run holds full results.|Code, highly compressed large embedded image or dense page. CPU, disk or memory exhaustion possible, magnitude UNVERIFIED.|Preflight before decoding, bound process resources and measure peak usage.|Medium|
|13 P2|API replaceImage/deleteImport, R catalogue_delete_import and W run cleanup leave unused assets.|Code, replace twice or delete rejected swatch import. Unreferenced product objects can remain.|Reference-aware inventory, retention window and repeatable cleanup protecting published objects.|Medium|
|14 P2|Review commit has separate writes. UI CatalogueWorkspace and API actionSchema restrict bulk edits.|Code, save image then fail field validation, or repair 100 missing codes. Partial saves and repetitive work.|Show saved steps, provide versioned batch corrections and missing-row creation.|Medium|
|15 P2|W run drops detailed reasons from persisted issues and omits E layout diagnostics.|Measured zero issues on severe misses. Support cannot locate discarded cells from job status.|Persist redacted rejection counts, stage reasons and pages with suspicious coverage.|Small|
|16 P3|G extractGeometry and E matchedImages rerun XML extraction. K catalogue_checkpoint grows page JSON.|Code, process dense multi-page catalogue. Extra subprocess and checkpoint work, cost UNVERIFIED.|Profile first, reuse geometry and consider page-specific storage if measured worthwhile.|Medium|

## 13. 120-page kitchen showroom assessment

1. **Upload.** One 120-page file fits the page check if ≤20 MiB and readable. No guarantee about the actual file size. A running worker is necessary.
2. **Extract.** 80 cabinet finishes resemble the highest-risk two-line grid. 25 countertop options may work in metric slab blocks but lose structured fields in grids. 15 hardware items may match labeled rows or narrow sheet rules. Variant grouping may reduce rows intentionally. Reconcile 120 source identities and separate options, without assuming exactly 120 output rows. No predicted success percentage.
3. **Review and correct.** Compare all pages against the PDF, including pages with no candidates. Check every code, image, option and unit. Missing prices are valid. Printed prices missing from output require correction. Manual image uploads and splits help but do not recover omitted products automatically.
4. **Approve.** A named reviewed product can enter the active library without price, image or SKU. If 120 candidates survive, five full 24-row pages require individual review. Resolve SKU collisions and verify existing-product updates independently.
5. **Publish and select.** Staff must choose approved IDs in a digital catalogue or session. Library reads include options and attributes. Active studio filtering depends on category/surface mappings in M categorySurfaces and catalogueProducts. Shared session reads expose core fields and images with limited detail. Missing or wrong photos directly affect selection. The current workflow cannot reliably deliver the requested low-correction outcome.

## 14. Incremental remediation roadmap

1. **Establish regression gates.** Preserve the existing railing expectation, annotate every tile and swatch, label kitchen negatives and genuine image pairs. Report field recall only where printed, false attributes where absent, abstentions, wrong photos and missing pages separately.
2. **Resolve P0 before expanding use.** Reconcile cell and page extraction, retain code/name/spec lines and bind verified image evidence. Require every omitted or ambiguous region to be accounted for in review. Rerun all local fixtures and unseen supplier layouts.
3. **Protect lifecycle integrity.** In an isolated migrated database test duplicate uploads, option updates, concurrent edits, tenant boundaries, stale leases, partial pages, storage failure and deletions. Assert published rows, image paths, customer-visible values and rollback outcomes.
4. **Qualify a pilot.** Benchmark representative 100/120/300-page documents with real staging storage, two consumers, restarts and cancellation. Verify 500-page rejection. Measure reviewer minutes, corrections, residual errors and selected-product accuracy with showroom staff. Agree release thresholds before testing. No architecture replacement is justified by these results.

## 15. Production-readiness verdict

Engineering judgments on a 0–10 scale, not measured accuracy percentages.

|Category|Score|Basis|
|---|---:|---|
|PDF ingestion reliability|6|Bounded upload, durable queue and leases, deployment untested|
|Text extraction|6|Good accessible text, brittle layout interpretation|
|OCR capability|4|Two generated successes, sparse-page English gate|
|Product detection|3|Silent swatch loss and prose false positives|
|Attribute extraction|3|Tile structured fields missed despite visible source|
|Image association|3|Strong simple tile result, false heading matches and no scan association|
|Data validation|4|Schema limits and warnings, weak semantic checks|
|Database integrity|6|Tenant constraints and atomic publication, update drift and identity gaps|
|Retry and error handling|5|Checkpoint support, partial reviews stranded|
|Processing performance|5|43 pages completed locally, production capacity unknown|
|Human review workflow|6|Useful evidence and corrections, expensive reconciliation|
|Production readiness|3|Unresolved silent identity and image failures|

**Overall verdict — Functional prototype.** The system can generate useful review drafts and has a credible publication boundary. The measured omissions, false illustrated records and failing regression make general manufacturer conversion unreliable. Keep use supervised with source reconciliation until the P0 cases and persistence checks pass.

