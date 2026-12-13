# Bundled source manifest

Files copied from the repository into `source/`, preserving their relative paths. Sizes are bytes. Files are source/test/migration assets only; no `.env*`, dependencies, lockfiles, build output or sample PDFs are included.

| Path | Purpose | Bytes |
|---|---|---:|
| `app/(workspace)/catalogue/page.tsx` | Catalogue workspace route. | 793 |
| `app/(workspace)/onboarding/page.tsx` | Onboarding route. | 1291 |
| `app/api/catalogue/active/route.ts` | Design Studio active catalogue API. | 933 |
| `app/api/catalogue/route.ts` | Catalogue upload, read, review and delete API. | 21465 |
| `app/api/onboarding/route.ts` | Onboarding state API. | 521 |
| `app/api/products/[id]/ai-enrich/route.ts` | Separate product image AI action. | 2836 |
| `components/catalogue/catalogue-workspace.tsx` | Catalogue document/product/review UI. | 57722 |
| `components/catalogue/import-notifications.tsx` | Import status notifications. | 4786 |
| `components/catalogue/review-dialog.tsx` | Candidate corrections and decisions. | 19742 |
| `components/catalogue/source-page-preview.tsx` | Source PDF preview. | 2358 |
| `components/catalogue/upload-dialog.tsx` | PDF selection and upload progress. | 12159 |
| `components/design-studio/catalogue-finishes.tsx` | Studio material picker. | 7901 |
| `components/onboarding/onboarding-flow.tsx` | Onboarding catalogue step. | 13651 |
| `lib/catalogue/identification.mjs` | Taxonomy and product grouping. | 12403 |
| `lib/catalogue/model.mjs` | PDF validation and extraction schema/parser. | 10418 |
| `lib/catalogue/overview.ts` | Catalogue metrics. | 3542 |
| `lib/catalogue/service.ts` | Product and asset persistence reads. | 4579 |
| `lib/catalogue/types.ts` | Catalogue data types. | 3214 |
| `lib/image-compression.ts` | Client image compression helper. | 1255 |
| `lib/onboarding/model.ts` | Onboarding step model. | 1409 |
| `lib/onboarding/server.ts` | Onboarding state persistence. | 4615 |
| `lib/product-assets/catalogue-materials.ts` | Studio texture readiness rules. | 4470 |
| `lib/supabase/auth.ts` | Vendor authorization context. | 8429 |
| `lib/supabase/server.ts` | Supabase server client. | 3678 |
| `scripts/catalogue-evaluate.mjs` | Extraction regression evaluator. | 12198 |
| `scripts/catalogue-extractor.mjs` | PDF text/OCR/image extraction. | 17666 |
| `scripts/catalogue-worker.mjs` | Queue worker, retries, checkpoints and storage. | 6541 |
| `scripts/dev.mjs` | Local app and worker launcher. | 1215 |
| `supabase/migrations/20260529000000_product_ai_metadata.sql` | Product image AI metadata columns. | 101 |
| `supabase/migrations/20261128052329_vendor_isolation.sql` | Tenant isolation and private storage policies. | 6366 |
| `supabase/migrations/20261130090000_catalogue_digitisation.sql` | Import tables, product metadata, queue and RLS. | 14009 |
| `supabase/migrations/20261203120000_catalogue_review_and_checkpoints.sql` | Checkpoint, split/merge and categories. | 12767 |
| `supabase/migrations/20261204120000_catalogue_delete_import.sql` | Import deletion cascade. | 1088 |
| `supabase/migrations/20261205063357_catalogue_production_review.sql` | Review confirmation and publish workflow. | 17148 |
| `supabase/schema.sql` | Base database schema/buckets. | 8792 |
| `tests/catalogue.database.sql` | Database function tests. | 18767 |
| `tests/catalogue.e2e.spec.ts` | Catalogue browser workflow tests. | 27161 |
| `tests/catalogue.test.mjs` | Parser/extractor unit tests. | 15371 |
| `tests/studio.e2e.spec.ts` | Studio catalogue handoff tests. | 13412 |

## Exclusions

- `.env*`: credentials and deployment configuration; never read or copied.
- `node_modules/`, `.next/`, lockfiles and generated output: dependencies/build artifacts, not source evidence.
- PDFs, extracted images and `tmp/`, `output/`, `.playwright-cli/`: test/sample or generated assets; user restricted STEP 3 to `/samples/` and prohibited bundling sample PDFs.
- Unrelated application files, migrations and tests: not directly involved in the catalogue importer or its Studio handoff.
