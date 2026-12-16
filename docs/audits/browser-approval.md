# Browser catalogue import and approval · 15 December 2026

Applied `20261215120000_browser_catalogue.sql` through the configured Supabase project's SQL editor in a transaction. The project had no Supabase migration history table. Before a future CLI migration push, reconcile the project's migration history to avoid applying existing changes twice.

Ran the local Next.js app with `NEXT_PUBLIC_CATALOGUE_BROWSER=1`. Playwright signed into a temporary showroom in Chrome, selected each sample through PDF imports, checked that This browser was selected, left hints empty, uploaded and processed each file, then clicked Approve ready products once per document. The app used the configured Supabase database and Storage. No responses were mocked. All five completion and approval requests returned HTTP 200 with zero skipped approvals.

| PDF | Pages analysed | Detected | Published | In review | Primary images | Other images |
|---|---:|---:|---:|---:|---:|---:|
| 02_tile-catalogue_grid.pdf | 3 | 18 | 18 | 0 | 18 | 0 |
| 05_decor-swatch-sheet.pdf | 3 | 36 | 36 | 0 | 36 | 0 |
| kitchenbook-2.pdf | 43 | 77 | 77 | 0 | 64 | 0 |
| core-railing-catalogue.pdf | 24 | 180 | 179 | 1 | 179 | 12 |
| aluminium-railing.pdf | 56 | 110 | 101 | 9 | 101 | 0 |
| **Total** | **129** | **421** | **411** | **10** | **398** | **12** |

Verified one job per file, no reported page failures, no remaining staged pages, one distinct product per approved candidate and no duplicate nonempty SKUs. Compared saved names, SKUs, applicable prices and primary image paths with their candidate records. Checked SHA-256 hashes of the five originals against the samples and of the previews and published JPEGs against their upload manifests. CORE preserved 123 products with priced options and 33 parent SKU references.

The kitchen parser allows configuration records without images. Thirteen were published this way. CORE held back an Adjustable Jointer on page 22 with no image. Aluminium held back two conflicting index references on pages 25 and 33, four bracket crops on page 49 and three finishes on pages 31 and 51. Both railing jobs remained in review while their eligible products were published.

Removed the temporary showroom, login and 553 stored test objects after verification. The feature flag is local. The 97.6% approval rate measures the share of detected records that passed automatic checks. This run did not establish how many products were missed or independently verify every source field and image association. The 90% zero-edit target remains unproven.
