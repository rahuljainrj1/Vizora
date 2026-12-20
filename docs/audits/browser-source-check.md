# Browser extraction source check · 17 December 2026

Chrome processed 129 pages from five original local samples with no reported page failure. The benchmark bypassed saved checkpoints. The denominator includes 33 distinct handrails and accessories on aluminium page 30 and 11 pipe groups, fittings and anchors on page 50. Repeated installed and section views count once. Unlabelled display examples and editorial pictures are excluded.

| Sample | Matched annotated records | Expected |
|---|---:|---:|
| Tiles | 18 | 18 |
| Decor | 36 | 36 |
| Kitchen | 77 | 77 |
| CORE | 180 | 180 |
| Aluminium | 110 | 154 |
| Total | 421 | 465 |

The annotated match rate was 90.54%. The 44 missed records all came from the two aluminium pages above. These development checks cover identities, available labelled fields, image boxes or interior points, CORE price amounts and selected relationships. Incomplete annotation of technical attributes, pricing units and variants limits the conclusion. Full zero-edit accuracy remains unmeasured.

The 13 kitchen configurations now require actual image regions. On kitchen page 33 GR reads “round handle” and EF reads “round handle bar”. Aluminium page 51 prints “Zirconiujm Matt” and “Zirconium Glossy”. The browser benchmark preserves both spellings. The two index discrepancies, four bracket rows, three finishes and CORE CRAJ-5 passed. All 23 affected output crops were visually reviewed.

Compared 421 primary JPEGs with Poppler renders at the extracted coordinates using mean absolute RGB difference after resizing to 32 × 32. Seven differences above 15 prompted visual review. Five showed isolated hardware without surrounding glass or page elements. Two LED parts were missing lighting overlays. CORE was rerun using rendered LED crops and the blue strips were verified visually. Pixel similarity checks fidelity to the selected region. Independent annotations check region selection.

Reproduce with CATALOGUE_CAPTURE=1 npm run benchmark:client followed by node scripts/catalogue-image-audit.mjs and node scripts/catalogue-browser-score.mjs. The image audit requires pdftoppm and sharp. The separate browser component test interrupts a final upload and checks recovery with mocked endpoints. No new live approvals were made.

## Follow-up live run on 17 December 2026

This run supersedes the earlier 421-record result. A separate QA showroom used the local Next app with real Supabase auth, database and private storage. Chrome uploaded each PDF without hints and clicked the bulk approval button once per document. All five jobs completed. There were no skipped approvals, duplicate nonempty SKUs, remaining staged pages or reported page failures.

| Source | Pages | Approved | Primary images | Total image references |
|---|---:|---:|---:|---:|
| Tiles | 3 | 18 | 18 | 36 |
| Decor | 3 | 36 | 36 | 72 |
| Kitchen | 43 | 77 | 77 | 130 |
| CORE | 24 | 180 | 180 | 192 |
| Aluminium | 56 | 154 | 154 | 154 |
| Total | 129 | 465 | 465 | 584 |

Page 30 contributed 33 handrail and connector records. Page 50 contributed three pipe groups, six accessories and two anchors. Checked the 44 crops visually, including their position relative to the printed captions. The new parsers depend on repeated sizes, English headings and the column geometry of these two layout families.

The live manifests matched all 465 annotated identities and image regions. Matching uses case and whitespace normalization. Checked 354 codes, 245 names, 93 finishes, 21 dimension fields, 98 categories, 54 brands, 12 variant sets, 53 material fields, one thickness, 33 parent relationships, 18 tile price/currency/unit sets, 355 CORE amount/currency pairs and 30 profile units. All annotated comparisons passed. Compared the staged field values with saved candidates and checked linked product names, SKUs, applicable prices, dimensions, options and image paths. The 465 figure measures the labelled set. Full technical specifications, completeness of the source inventory and general supplier accuracy remain unverified.

For recovery, intercepted and aborted the first signed image PUT for CORE page 24. The browser submitted 25 page batches for 24 pages, finalized once and approved 180 distinct products. The original user log does not establish that this exact failure caused the original stall.

Design Studio's live active endpoint and material validator returned 18 floor, 72 cabinet and 17 worktop choices. Chrome captured and reopened one IndexedDB selection per surface. Mirrored samples use preview defaults of 1 metre square and roughness 0.55. They need physical calibration for scale-sensitive designs. Hardware and editorial photos have no corresponding 3D assets. A subsequent local browser check of pages 30, 31, 50 and 51 retained all 83 records and moved 39 metal finishes out of the cabinet category. This last classification change was tested locally after live approval.

### Repeatable checks

Run the standard browser benchmark before the field audit. The generated suite exercises 60 geometry and field-order variations across four parser families with 630 expected rows. All passed. These cases share templates and synthetic artwork. They do not establish support for 60 unrelated supplier catalogues.

```sh
CATALOGUE_CAPTURE=1 npm run benchmark:client
node scripts/catalogue-field-audit.mjs
node scripts/catalogue-image-audit.mjs
node scripts/catalogue-layout-cases.mjs
CATALOGUE_PDF_DIR=tmp/client-benchmark/layouts npm run benchmark:client
node scripts/catalogue-layout-cases.mjs --score
```
