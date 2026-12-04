# Catalogue extraction

## Audit

The Next.js catalogue route validates the PDF, writes the original into the private `catalogue-sources` bucket, and calls `catalogue_enqueue`. The standalone Node worker claims jobs by lease and downloads each PDF. Poppler reads the text layout and renders previews. For sparse pages, Tesseract reads rasterized pages, with an existing crop fallback. The repo's parser recognizes labelled fields, product tables, slab specification blocks, and brochure spreads. This flow runs locally on the worker without an AI API, model prompt, or Edge Function.

`catalogue_finish` writes candidates by document, page, and ordinal and moves the job into review. The review route signs source and image URLs after resolving the vendor. `catalogue_decide` publishes reviewed fields to `products` and images to `product_images`. Product variants use `product_options`. Browser roles cannot query the ingestion and candidate tables or execute the catalogue RPCs.

The original extractor treated all evidence as low confidence, copied the upload category when extraction did not supply one, and lacked cross-page grouping or progress checkpoints. The built-in PDF illustrates an image association failure. The largest image on the Fluted Stone Railing page is a ceiling-fan advertisement. The original extractor attached it to the railing. The test database access paths available for the configured Supabase project did not allow retrieval of stored production candidates, so this finding comes from running the original extractor on the checked-in PDF and visually examining page 3.

## Extraction and review

- The parser preserves explicit model and SKU fields separately, reads technical product sheets with adjacent ordering tables, and ignores labelled reference records such as installation guides. It retains the existing labelled, brochure, slab, and OCR paths.
- Category rules use product type, name, or description. Ambiguous and unknown types stay unclassified. The upload category remains visible as a suggestion. Approval stores the parent and child relationship, tags, and explicit variant options with their SKUs.
- Image assignment uses Poppler bounds, caption or SKU proximity, and an ambiguity margin. A dominant image with weak association remains available for reviewer selection. The source preview is stored separately.
- Repeated same-SKU, same-name records with compatible fields retain each page as evidence. Variants with distinct SKUs need an explicit shared model and name, consistent product fields, and distinct colours or finishes before grouping. A reviewer can merge selected candidates from the same PDF, split a candidate into two reviews, or ignore a candidate individually. The existing page-skip action can still ignore the entire page.
- The review queue prioritizes low-confidence results. The worker controls the confidence bands with `CATALOGUE_CONFIDENCE_MEDIUM` and `CATALOGUE_CONFIDENCE_HIGH`. Scores are heuristics. Every candidate still requires explicit approval before publication.
- Successful pages are checkpointed under the active lease and keyed by the PDF bytes, hints, thresholds, and extractor version. A failed job can retry OCR, previews, and image extraction for unfinished pages. Successful pages are reused. Partial imports can enter review with the affected page numbers listed on the upload. A partial import that has entered review currently has no targeted page retry.

## Repeat the evaluation

Requirements are Node, the repository dependencies, Poppler including `pdftohtml`, and Tesseract with English language data. Run `npm run test:catalogue` for regression tests. Run `tests/catalogue.database.sql` in a disposable migrated database.

The evaluation harness includes the checked-in Vizora sample and authored pages with labelled records, a product table, an installation reference, multiple images, a repeated product, a family of variant SKUs and an image-only scan. It can also evaluate two visually annotated pages from the public Salice Futura supplier sheet. The supplier PDF is downloaded separately. Its SHA-256 is `27b5a19e8a471315ae12e98c6e6a9c823df27057c11026d244034481bca8adc0`. [Salice Futura 65500 technical sheet](https://www.salice.com/downloads/2230/984/Salice-Futura-Self-closing-65500-ENG.pdf)

To compare against the extractor before this change, run from the implementation checkout with `BASE_REF` set to the pre-change revision. Omit the PDF argument to run the included corpus alone.

```sh
baseline=$(mktemp -d)
mkdir -p "$baseline/scripts" "$baseline/lib/catalogue"
git show "$BASE_REF:scripts/catalogue-extractor.mjs" > "$baseline/scripts/catalogue-extractor.mjs"
git show "$BASE_REF:lib/catalogue/model.mjs" > "$baseline/lib/catalogue/model.mjs"
ln -s "$PWD/node_modules" "$baseline/node_modules"
node scripts/catalogue-evaluate.mjs "$baseline/scripts/catalogue-extractor.mjs" /path/to/Salice-Futura-Self-closing-65500-ENG.pdf
```

### Measured comparison

| Metric | Included corpus before | Included corpus after | Salice before | Salice after |
| --- | ---: | ---: | ---: | ---: |
| Identification precision | 5/10 | 7/7 | No predictions | 3/3 |
| Identification recall | 5/7 | 7/7 | 0/3 | 3/3 |
| Category and subcategory | 1/7 | 7/7 | 0/3 | 3/3 |
| SKU field | 4/7 | 7/7 | 0/3 | 3/3 |
| Annotated attributes | 4/9 | 9/9 | 0/4 | 4/4 |
| Image association checks | 0/3 | 3/3 | 0/3 | 3/3 |
| Duplicate decisions | 1/2 | 2/2 | No labelled pairs | No labelled pairs |
| Failed PDFs | 0/3 | 0/3 | 0/1 | 0/1 |

Identification uses one matching candidate per annotated name and starting page, preferring matching SKUs for ambiguous names. Field metrics count missed products as errors. The included image checks cover two fixture images and the correct decision to leave the railing image unset. The supplier image checks compare decoded image data with the manually identified images. The supplier attribute checks include the ten orderable runner SKUs and both source pages. This is a small development corpus and has no independent estimate of accuracy across unseen supplier catalogues.

## Database setup

Apply the base schema and earlier migrations first. Then apply `20261130090000_catalogue_digitisation.sql` before `20261203120000_catalogue_review_and_checkpoints.sql`. Apply `20261204120000_catalogue_delete_import.sql` after them to enable deletion of finished imports. Apply the catalogue migrations before deploying the updated application.

If the review migration fails with `42P01: relation "public.ingestion_jobs" does not exist`, check the schema in that same Supabase project:

```sql
select to_regclass('public.ingestion_jobs') as ingestion_jobs,
       to_regclass('public.catalog_documents') as catalog_documents,
       to_regclass('public.catalogue_candidates') as catalogue_candidates;
```

If all three values are null, apply the catalogue digitisation migration, then retry the review migration. If only some are present, inspect the migration history and resolve the partial installation before retrying. The original digitisation migration creates the tables together with their constraints, policies, bucket, and RPCs. Browser-based upload, signing, and review tests require the disposable Supabase configuration specified in `playwright.catalogue.config.ts`.
