# PDF catalogue import

## Pipeline and audit

The Next.js catalogue handler validates a bounded multipart upload and PDF signature, stores the original in the private `catalogue-sources` bucket, and enqueues a tenant-scoped job. The Node worker claims a lease before downloading the original. Poppler reads layout text, renders previews, and identifies embedded images. Tesseract runs on pages with very little readable text and can retry with a crop for known layouts. The parser retains the labelled product, table, slab, technical sheet, and brochure paths. Extraction uses local tools.

The Playwright product review found HTTP 500 on a manual case-variant SKU conflict. Manual creation and editing now return HTTP 409 for a unique violation. The audit also confirmed that earlier image extraction could offer a ceiling-fan advert on the sample railing page and that approval could attach the entire PDF page when no photo was selected. The sample railing now enters review without a selected photograph. Its page preview and individual embedded image choices are available for inspection.

## Owner workflow

1. Upload a PDF up to 20 MB and 300 pages. Watch its progress on **PDF imports**.
2. Open **Review products** or **Browse source**. Review shows the original PDF, page previews, original text, extracted fields, document page numbers, and field-level warnings. Supplier terms remain in the evidence even when a canonical category is applied.
3. Check the name, SKU where present, category, measurements, pricing, and images. Correct fields, upload a replacement, or select up to eight embedded images. The first selected image becomes the primary image. Approval can leave the image and supplier SKU empty.
4. Choose **Approve product** for a single reviewed product or **Mark reviewed** to prepare it for bulk approval. Saved edits and category reassignment require a fresh confirmation. Search by name or SKU and filter by category or review status. Select candidates to reassign their category together.
5. Resolve duplicate SKUs by correcting a code, marking the candidate as a duplicate, or explicitly updating the matching catalogue product. An update applies supplied values and selected images, retains unspecified values and existing options, and records the new source. The update requires explicit confirmation.

The editable review queue covers review required, ready for approval, and drafts. Approved and rejected records remain available as read-only evidence. A filled product name and an explicitly confirmed current review are required for approval. The server excludes unresolved case-insensitive SKU conflicts from bulk approval. Approved records retain document and page references and a source-evidence snapshot. Missing supplier SKUs remain SQL NULL.

## Taxonomy and extraction limits

The taxonomy in `lib/catalogue/identification.mjs` provides showroom categories, aliases, and subcategory patterns. The core options include Cabinet Finishes, Countertops, and Hardware. Existing cabinetry, flooring, wall covering, and fixture categories remain supported. Product material, colour, finish, brand, and variants are independent fields. Unknown category terms stay in source evidence. The uniqueness check applies to product SKUs. Review variant SKUs for supplier-code overlaps. Reviewers can choose a known category, an existing tenant category, or leave the product uncategorized.

Prices use the printed amount, currency, and pricing unit where explicitly supported. Ambiguous prices remain as source text and need verification. OCR runs with English language data. Image-only pages, graphic text, stylized typography, sparse headings, mixed layouts, merged table cells, and local pricing conventions can require manual correction. Image proximity helps with captioned product cards and selected technical layouts. The worker bounds decoded image sizes and offers up to 24 embedded choices per page. Uncertain images remain selectable and require inspection. For a scan without separately extractable product images, upload a photo or leave the image empty.

Check whether apparently empty pages contain missed products. Extraction can produce partial results. The imports list shows the affected page, stage, and candidate ordinal when available. A failed import can be retried, with completed pages reused when the PDF checksum, hints, thresholds, and extractor version match. A partial import with saved candidates can proceed through review. Targeted re-extraction of pages in an existing review remains unsupported.

## Deployment and operations

Apply existing catalogue migrations before `20261205063357_catalogue_production_review.sql`, then deploy the worker and Next.js application together. The new migration adds document page previews, job extraction issues, per-version review confirmation, a tenant-scoped normalized SKU unique index, and service-only publish, conflict, and batch-category RPCs. Existing reviews require confirmation before publication. Existing signed storage access stays tenant-scoped.

Check for legacy normalized SKU collisions before migrating. Resolve them in the catalogue before retrying a failed index creation. The migration preserves product rows and requires staff to resolve conflicts.

```sql
select vendor_id, lower(btrim(sku)) as normalized_sku, count(*)
from public.products
where sku is not null
group by vendor_id, lower(btrim(sku))
having count(*) > 1;
```

Run `npm run catalogue:worker` with Poppler and the Tesseract English language data installed. PDF commands have a 60-second timeout, OCR has a 45-second timeout per invocation, and worker storage requests have a 45-second timeout with bounded retries for transient failures. The worker checks a 30-minute job budget between pages. A retry can continue from saved pages. Job leases protect checkpoints and finish operations. An expired lease can be retried from the failed status. Temporary files are removed after a job. Consult worker logs with the job ID for extraction details.

## Repeatable evaluation

```sh
npm run test:catalogue
node scripts/catalogue-evaluate.mjs
npm run test:catalogue:e2e -- --list
```

Run `tests/catalogue.database.sql` on a disposable database after applying the migrations. For the full browser workflow, configure `CATALOGUE_TEST_SUPABASE_URL`, `CATALOGUE_TEST_SUPABASE_ANON_KEY`, and `CATALOGUE_TEST_SUPABASE_SERVICE_ROLE_KEY` for a disposable local Supabase stack and run `npm run test:catalogue:e2e`. The suite creates separate owners and runs the real local extraction worker. Set `CATALOGUE_TEST_BROWSER_CHANNEL=chrome` to use an installed Chrome instead of the bundled browser.

The fixture harness uses the checked-in sample PDF and generates catalogue cards with embedded images, a price table, unusual title and specification layouts, repeated and case-variant SKUs, missing fields, image-only scans, and a malformed document. It also simulates a failed preview write to verify page-specific reporting. Expectations are in `scripts/catalogue-evaluate.mjs`.

| Check | Text-based fixtures | Scanned fixtures |
| --- | ---: | ---: |
| Product detection precision and recall | 9/9 each | 2/2 each |
| Category and subcategory | 9/9 | 2/2 |
| SKU | 9/9 | 2/2 |
| Attributes | 7/7 | 4/4 |
| Price, currency, and pricing unit | 6/6 | 3/3 |
| Image assignment or correct omission | 3/3 | 2/2 |
| Duplicate cases | 3/3 | — |
| Localized preview failure | 1/1 | — |
| Malformed PDF rejection | 1/1 | — |

Detection matches annotated product name and start page, preferring a matching SKU where names repeat. Field checks include explicit expectations for missing values. Image checks cover both selected embedded assets and correctly unassigned images. These results describe the included development fixtures. Accuracy on unseen supplier catalogues remains unmeasured.
