# Browser catalogue imports

## Rollout

The browser importer is opt-in. Apply the browser catalogue migration to a test Supabase instance after the existing catalogue migrations, set `NEXT_PUBLIC_CATALOGUE_BROWSER=1` before building, and use `npm run dev:app` for browser-only development. The upload dialog lets the owner choose the browser or the existing server worker. The standard development command also starts that server worker. Keep the flag off for production until the holdout test and a live storage integration test pass.

The npm build and development hooks bundle the module worker and copy PDF.js resources, English OCR data and inference runtimes into the ignored `public/catalogue-engine` directory. Run `node scripts/build-catalogue.mjs` after changing worker code in an already-running dev session. The worker requires a secure context, module workers, OffscreenCanvas and WASM. There is no required model download. OCR runs on the device. The optional image classifier needs a compatible quantized Transformers.js image-classification model at `public/catalogue-models/product-region` and `NEXT_PUBLIC_CATALOGUE_MODEL=1`. No classifier weights are included or validated. Only an uncertain crop can be vetoed. There is no cloud model fallback.

## Ownership and recovery

The owner signs in and selects a PDF. The original is uploaded to private storage before extraction. This is not an offline import. The browser runs page analysis, OCR, region detection, reconciliation and image extraction locally. One page at a time is staged on the server. The browser uploads previews and product JPEGs to signed, tenant-specific destinations. The server validates shapes and evidence, recalculates eligibility and checks stored object metadata before committing. It trusts the authenticated owner's supplied evidence and does not independently read the PDF to verify the extracted facts.

A document key combines the engine version, tenant and file bytes. Re-selecting the file returns the existing job or resumes an incomplete import. Cancellation terminates the worker. Interrupted runs can reuse layout and region checkpoints for 24 hours when IndexedDB is available. Completed imports clear those checkpoints. Incomplete source documents and staged files persist for retry. There is no automatic cleanup of abandoned server-side uploads. Do not treat cancelling as deleting the PDF.

The report indicates potential missing regions and unresolved entries. A high score measures rule agreement, not a calibrated probability. The owner can approve unchanged eligible entries together. Existing SKU collisions and edited entries require normal review. The underlying server review and publish checks still run. Turning the flag off hides the browser option and its bulk action. Existing jobs remain accessible through normal review.

## Validation

- Run `npm run test:catalogue` and `npm run typecheck`.
- Run `npx playwright test --config playwright.components.config.ts --grep "browser catalogue"` with local samples. This test mocks the API and object storage, exercises the actual worker and checks the responsive boundaries.
- Run `tests/catalogue-browser.database.sql` against a migrated disposable database. The test rolls back its fixtures.
- Run `npm run benchmark:client` with the five local PDFs in `samples`. Use `CHROME_CHANNEL` to change the installed browser. An optional filename substring and comma-separated page list limit the run. Subsets are diagnostic because the document index and neighbouring pages may be missing.
- For unseen suppliers, set `CATALOGUE_PDF_DIR` and `CATALOGUE_TRUTH_JSON`. The JSON object maps each exact filename to an object with a layout of `grid`, `swatch`, `table`, `technical` or `editorial` and a `records` array in the browser fixture format. The runner requires 30 annotated PDFs and tests each layout for 90% annotated passes, 98% precision and 95% recall. Check image, price and SKU metrics separately before rollout.

Raw text, boxes, reported issues and score details are written under ignored `tmp/client-benchmark`. Treat them as supplier data. The scorer uses one-to-one page and identity matching. Unresolved or missing records fail. Image checks require nonempty bytes and either 65% box intersection over union, correct omission or, for CORE parts, a manually marked interior point with no neighbouring point present. These checks do not verify image content or every edge of a crop. Only annotated fields count. Unlabelled fields, colour fidelity, every technical specification and the completeness of the annotations still require independent audit.

## Development benchmark on 15 December 2026

Chrome ran the worker on 129 pages. The final CORE rerun includes the extra check for an image hit on every part. These five inputs were used to develop the parsers and are unsuitable as an unseen release set.

| PDF | Expected | Identity matches | Eligible and passing annotated checks |
| --- | ---: | ---: | ---: |
| Tile grid | 18 | 18 | 18 |
| Decor swatches | 36 | 36 | 36 |
| Kitchen | 77 | 77 | 76 |
| CORE railing | 180 | 180 | 179 |
| Aluminium railing | 110 | 109 | 101 |
| Total | 421 | 420 | 410 |

The kitchen GR entry says “round handle” in the text layer while the fixture expects “round handle bar”. The scorer keeps that mismatch. CORE part CRAJ-5 has no confident crop. In the scan, two headers conflict with OCR of the index, four brackets require image verification and three finish captions failed verification or matching. Unlabelled content on other pages is outside these denominators. The 97.4% figure measures annotated checks on development PDFs only.
