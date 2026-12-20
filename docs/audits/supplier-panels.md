# Supplier panel regression

Five public catalogues from two suppliers cover 117 pages. The PDFs were used during development. They measure regression performance on the listed layouts only. They do not establish accuracy on unseen suppliers.

| Local filename and supplier PDF | Pages | Primary designs | Fields checked in addition to name, category, finish and image | Minimum exported long edge |
| --- | ---: | ---: | --- | ---: |
| [greenlam66.pdf](https://www.greenlam.co.in/media/pdf/4x10_ECatalogue.pdf) | 42 | 114 | Design code plus finish, sheet dimensions | 1055 px |
| [greenlam68.pdf](https://www.greenlam.co.in/media/pdf/Greenlam-Compact-Shade-card.pdf) | 21 | 82 | Décor number, available metric sizes | 1050 px |
| [greenlam73.pdf](https://www.greenlam.co.in/media/pdf/Greenlam-HD-Gloss-E-catalogue.pdf) | 16 | 51 | Design code plus finish | 888 px |
| [orient3.pdf](https://images.orientbell.com/media/downloadcatalog_downloadcatalog/d/o/dora_395x395mm_cermaic_floor_tile_catalogue_2026.pdf) | 13 | 20 | Tile size | 450 px |
| [orient5.pdf](https://images.orientbell.com/media/downloadcatalog_downloadcatalog/6/0/600x600mm_ft_aurum_carving_catalogue.pdf) | 25 | 15 | Tile size | 560 px |

## Results

The final Chrome run matched 282 of 282 annotated primary designs with no extra records or failed pages. All 282 exported images passed the pixel comparison. The largest mean channel difference from the annotated region was 11.91 out of 255. Page-level warnings remain on introductory, palette and reference pages. The score covers the fields listed above.

## Scope

Count each primary design once. Retain distinct laminate finishes under different compound SKUs. Exclude suggested pairings, trend palettes, marketing photos and repeated placements of the same tile. The printed index and panel captions were used for laminate identities. When printed page references conflicted with actual placements, use the panel itself, including Bandung Teak and Statuario on pages 28 and 29. Compact dimensions are the marked columns in the size matrix on PDF page 21. Orientbell names and dimensions come from the tile captions. The Aurum finish describes the series.

The benchmark compares against the versioned fixture, without loading any expected records into the extraction worker. Each row must match one eligible record on its source page, all listed fields ignoring case and spacing, a nonempty image and a source box with intersection over union of at least 0.65. Missing or unresolved products fail. The pixel audit also compares the actual exported JPEG to the annotated region rendered by Poppler. Flag a mean absolute difference over 15 per RGB channel on a 32 × 32 comparison. This catches mismatched images but cannot guarantee sharpness, calibrated colour or preservation of fine detail. The original bitmap remains the resolution limit.

This benchmark does not test prices, packing data, all technical specifications, manufacturer metadata, installation suitability or live publication. Separate browser checks on aluminium page 30 and CORE page 3 found 26 and four child records respectively, all pointing to an extracted parent SKU. The preview component test uses fixtures. Existing records need a stored parent SKU to show relationships. New rendering applies on extraction and leaves previously saved images unchanged.

## Reproduce

Save the linked files under the filenames above in tmp/client-benchmark/real. The image audit uses Poppler on the development machine. The customer browser does not need it.

```sh
export CATALOGUE_PDF_DIR=tmp/client-benchmark/real
export CATALOGUE_TRUTH_JSON=tests/fixtures/supplier-panels.json
export CATALOGUE_CAPTURE=1
CATALOGUE_REGRESSION=1 node scripts/catalogue-browser.mjs
node scripts/catalogue-image-audit.mjs
```

Detailed output goes to tmp/client-benchmark/regression.json and pixel-audit.json. The separate holdout release gate still requires 30 documents spanning five layout families.

## PDF fingerprints

```
e470702487a6bf282fdd93d88454e2d597ef22da3b0203b1f2dafbc2340a5946  tmp/client-benchmark/real/greenlam66.pdf
fb06be0919c406e8704b93f574222a6caf77ad552953a21b6ce9e0ec82a3946e  tmp/client-benchmark/real/greenlam68.pdf
5a296d98e16b015e3a06384ba8bfb7118561c0281533736e71a87c3b2ec8f308  tmp/client-benchmark/real/greenlam73.pdf
07b5c3d4ce10f290e8ce5ed7042a4846a0fc748f02342d2885d292ef0eeb84aa  tmp/client-benchmark/real/orient3.pdf
4724e183002f6e1dfc32396915ec291fb3ba5683d6c9840f2a9fa17917408b3c  tmp/client-benchmark/real/orient5.pdf
```

## Live Supabase verification

The local application used the configured remote Supabase project with a dedicated QA vendor. The browser uploaded each PDF, processed all 117 pages and approved the ready records using the owner workflow. The five approval responses returned 20, 15, 114, 82 and 51 approved respectively for Dora, Aurum, 4×10, Compact and HD Gloss. No records were skipped. All 282 live primary image hashes matched the JPEGs checked against the PDF regions above.

Design Studio returned 35 usable floor materials and 247 usable cabinet materials. The editor changed the rendered kitchen for each of the following selections and restored the selected product after saving in the browser and reloading.

| Catalogue | Applied material | Surface |
| --- | --- | --- |
| Dora | BDM BRECCIA MARBLE GREY LT | Floor |
| Aurum | SAND DUNESTONE CARVING FT | Floor |
| 4×10 | GREY MAGIC | Cabinets |
| Compact | Plaster Wood | Cabinets |
| HD Gloss | Emerald | Cabinets |

A separate QA vendor imported a two-page fixture combining CORE page 3 and aluminium page 30. All 38 records were published. The products API returned 30 children with matching parents and 30 corresponding links from parents to children. The Products screen opened CBP 01 EC Slotted from CBP-01 and exposed its Main product link. This tests catalogue navigation. The kitchen editor applies surface materials and does not place railing hardware as 3D models.
