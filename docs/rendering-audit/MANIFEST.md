# Rendering audit source manifest

Paths are relative to this audit directory; source copies preserve original repository paths.

| Path | Purpose | Size (bytes) |
|---|---|---:|
| `source/app/(workspace)/design-studio/editor/[id]/page.tsx` | Design Studio page/route | 506 |
| `source/app/(workspace)/design-studio/page.tsx` | Design Studio page/route | 552 |
| `source/app/(workspace)/estimates/page.tsx` | Workspace estimates page | 528 |
| `source/app/(workspace)/sessions/[id]/estimates/[estimateId]/page.tsx` | Workspace session or estimate page | 1769 |
| `source/app/(workspace)/sessions/create/page.tsx` | Workspace session or estimate page | 559 |
| `source/app/(workspace)/sessions/page.tsx` | Workspace session or estimate page | 828 |
| `source/app/api/catalog-sessions/route.ts` | Catalogue session API route | 688 |
| `source/app/api/catalogue/active/route.ts` | Catalogue API route | 933 |
| `source/app/api/catalogue/route.ts` | Catalogue API route | 21465 |
| `source/app/api/design-studio/photo-layout/route.ts` | Photo layout API route | 5352 |
| `source/app/api/products/[id]/ai-enrich/route.ts` | Product API route | 2836 |
| `source/app/api/products/[id]/route.ts` | Product API route | 733 |
| `source/app/api/products/reorder/route.ts` | Product API route | 673 |
| `source/app/api/products/route.ts` | Product API route | 938 |
| `source/app/api/sessions/[id]/activity/route.ts` | Session, selection or estimate API route | 472 |
| `source/app/api/sessions/[id]/estimates/[estimateId]/documents/[documentId]/route.ts` | Session, selection or estimate API route | 713 |
| `source/app/api/sessions/[id]/estimates/[estimateId]/documents/route.ts` | Session, selection or estimate API route | 865 |
| `source/app/api/sessions/[id]/estimates/[estimateId]/reconcile/route.ts` | Session, selection or estimate API route | 1126 |
| `source/app/api/sessions/[id]/estimates/[estimateId]/route.ts` | Session, selection or estimate API route | 1032 |
| `source/app/api/sessions/[id]/estimates/route.ts` | Session, selection or estimate API route | 881 |
| `source/app/api/sessions/[id]/public-access/route.ts` | Session, selection or estimate API route | 943 |
| `source/app/api/sessions/[id]/route.ts` | Session, selection or estimate API route | 1346 |
| `source/app/api/sessions/[id]/selections/route.ts` | Session, selection or estimate API route | 1808 |
| `source/app/api/sessions/route.ts` | Session, selection or estimate API route | 963 |
| `source/app/api/uploads/catalog-asset/route.ts` | Asset upload API route | 2408 |
| `source/app/api/uploads/product-image/route.ts` | Asset upload API route | 2848 |
| `source/app/session/[id]/compare/page.tsx` | Shared customer session view | 57 |
| `source/app/session/[id]/error.tsx` | Shared customer session view | 450 |
| `source/app/session/[id]/layout.tsx` | Shared customer session view | 1100 |
| `source/app/session/[id]/loading.tsx` | Shared customer session view | 155 |
| `source/app/session/[id]/not-found.tsx` | Shared customer session view | 291 |
| `source/app/session/[id]/notes/page.tsx` | Shared customer session view | 55 |
| `source/app/session/[id]/page.tsx` | Shared customer session view | 287 |
| `source/app/session/[id]/shortlist/page.tsx` | Shared customer session view | 59 |
| `source/components/design-studio/catalogue-finishes.tsx` | Design Studio UI, state or preview component | 7901 |
| `source/components/design-studio/design-editor.tsx` | Design Studio UI, state or preview component | 15289 |
| `source/components/design-studio/design-library.tsx` | Design Studio UI, state or preview component | 18589 |
| `source/components/design-studio/design-storage.ts` | Design Studio UI, state or preview component | 1786 |
| `source/components/design-studio/designs.ts` | Design Studio UI, state or preview component | 4323 |
| `source/components/design-studio/kitchen-scene.module.css` | Design Studio UI, state or preview component | 640 |
| `source/components/design-studio/kitchen-thumbnail.tsx` | Design Studio UI, state or preview component | 939 |
| `source/components/design-studio/kitchen-viewport.tsx` | Design Studio UI, state or preview component | 5198 |
| `source/components/design-studio/material-snapshots.ts` | Design Studio UI, state or preview component | 3921 |
| `source/lib/catalogue/identification.mjs` | Catalogue product query and data model | 12403 |
| `source/lib/catalogue/model.mjs` | Catalogue product query and data model | 10418 |
| `source/lib/catalogue/overview.ts` | Catalogue product query and data model | 3542 |
| `source/lib/catalogue/service.ts` | Catalogue product query and data model | 4579 |
| `source/lib/catalogue/types.ts` | Catalogue product query and data model | 3214 |
| `source/lib/estimates/calculation.ts` | Selection-based estimate/PDF path | 5822 |
| `source/lib/estimates/document-layout.tsx` | Selection-based estimate/PDF path | 8949 |
| `source/lib/estimates/document-service.ts` | Selection-based estimate/PDF path | 7961 |
| `source/lib/estimates/reconciliation.ts` | Selection-based estimate/PDF path | 13323 |
| `source/lib/estimates/selection-source.ts` | Selection-based estimate/PDF path | 5086 |
| `source/lib/estimates/selection.ts` | Selection-based estimate/PDF path | 1770 |
| `source/lib/estimates/service.ts` | Selection-based estimate/PDF path | 10799 |
| `source/lib/kitchen-rendering/geometry.js` | Rendering engine, geometry, material assignment or room schema | 32091 |
| `source/lib/kitchen-rendering/photo-layout.ts` | Rendering engine, geometry, material assignment or room schema | 2827 |
| `source/lib/kitchen-rendering/postprocessing.js` | Rendering engine, geometry, material assignment or room schema | 2994 |
| `source/lib/kitchen-rendering/surface-materials.js` | Rendering engine, geometry, material assignment or room schema | 14435 |
| `source/lib/kitchen-rendering/viewport.js` | Rendering engine, geometry, material assignment or room schema | 15694 |
| `source/lib/product-assets/catalogue-materials.ts` | Material and catalogue-to-surface contract | 4470 |
| `source/lib/product-assets/materials.ts` | Material and catalogue-to-surface contract | 4530 |
| `source/lib/schemas/catalog.ts` | Product/session validation schema | 855 |
| `source/lib/schemas/product.ts` | Product/session validation schema | 1315 |
| `source/lib/schemas/session.ts` | Product/session validation schema | 2338 |
| `source/lib/schemas/vendor.ts` | Product/session validation schema | 1434 |
| `source/lib/supabase/auth.ts` | Supabase server/data access | 8429 |
| `source/lib/supabase/data.ts` | Supabase server/data access | 37141 |
| `source/lib/supabase/marketing.ts` | Supabase server/data access | 440 |
| `source/lib/supabase/read-all.ts` | Supabase server/data access | 430 |
| `source/lib/supabase/server.ts` | Supabase server/data access | 3678 |
| `source/lib/supabase/showroom-insights.ts` | Supabase server/data access | 2297 |
| `source/next.config.ts` | Next.js configuration | 882 |
| `source/package.json` | Runtime and development dependencies/scripts | 2083 |
| `source/public/environments/poly_haven_studio_1k.hdr` | Bundled environment HDR image | 1682195 |
| `source/public/materials/Granite001A/normal.jpg` | Bundled PBR texture map | 343771 |
| `source/public/materials/Granite001A/roughness.jpg` | Bundled PBR texture map | 628377 |
| `source/public/materials/Marble012/albedo.jpg` | Bundled PBR texture map | 1220876 |
| `source/public/materials/Marble012/normal.jpg` | Bundled PBR texture map | 342955 |
| `source/public/materials/Marble012/roughness.jpg` | Bundled PBR texture map | 535814 |
| `source/public/materials/Marble016/albedo.jpg` | Bundled PBR texture map | 1115823 |
| `source/public/materials/Marble016/normal.jpg` | Bundled PBR texture map | 340229 |
| `source/public/materials/Marble016/roughness.jpg` | Bundled PBR texture map | 337203 |
| `source/public/materials/Marble021/albedo.jpg` | Bundled PBR texture map | 1067026 |
| `source/public/materials/Marble021/normal.jpg` | Bundled PBR texture map | 339360 |
| `source/public/materials/Marble021/roughness.jpg` | Bundled PBR texture map | 348218 |
| `source/public/materials/Plaster001/albedo.jpg` | Bundled PBR texture map | 828790 |
| `source/public/materials/Plaster001/roughness.jpg` | Bundled PBR texture map | 367391 |
| `source/public/materials/Tiles010/albedo.jpg` | Bundled PBR texture map | 339793 |
| `source/public/materials/Tiles010/ao.jpg` | Bundled PBR texture map | 43066 |
| `source/public/materials/Tiles010/normal.jpg` | Bundled PBR texture map | 950290 |
| `source/public/materials/Tiles010/roughness.jpg` | Bundled PBR texture map | 483510 |
| `source/public/materials/Tiles036/albedo.jpg` | Bundled PBR texture map | 362063 |
| `source/public/materials/Tiles036/normal.jpg` | Bundled PBR texture map | 1049226 |
| `source/public/materials/Tiles036/roughness.jpg` | Bundled PBR texture map | 352867 |
| `source/public/materials/Tiles107/albedo.jpg` | Bundled PBR texture map | 271201 |
| `source/public/materials/Tiles107/ao.jpg` | Bundled PBR texture map | 79930 |
| `source/public/materials/Tiles107/normal.jpg` | Bundled PBR texture map | 560108 |
| `source/public/materials/Tiles107/roughness.jpg` | Bundled PBR texture map | 208620 |
| `source/public/materials/ash_veneer/albedo.jpg` | Bundled PBR texture map | 592273 |
| `source/public/materials/ash_veneer/ao.jpg` | Bundled PBR texture map | 640909 |
| `source/public/materials/ash_veneer/normal.jpg` | Bundled PBR texture map | 397524 |
| `source/public/materials/ash_veneer/roughness.jpg` | Bundled PBR texture map | 797439 |
| `source/public/materials/black_oak_veneer/albedo.jpg` | Bundled PBR texture map | 580236 |
| `source/public/materials/black_oak_veneer/ao.jpg` | Bundled PBR texture map | 613380 |
| `source/public/materials/black_oak_veneer/normal.jpg` | Bundled PBR texture map | 390277 |
| `source/public/materials/black_oak_veneer/roughness.jpg` | Bundled PBR texture map | 565446 |
| `source/public/materials/concrete_floor_worn_001/albedo.jpg` | Bundled PBR texture map | 118806 |
| `source/public/materials/concrete_floor_worn_001/ao.jpg` | Bundled PBR texture map | 124987 |
| `source/public/materials/concrete_floor_worn_001/normal.jpg` | Bundled PBR texture map | 110906 |
| `source/public/materials/concrete_floor_worn_001/roughness.jpg` | Bundled PBR texture map | 181942 |
| `source/public/materials/granite_tile/albedo.jpg` | Bundled PBR texture map | 676597 |
| `source/public/materials/granite_tile/ao.jpg` | Bundled PBR texture map | 456910 |
| `source/public/materials/granite_tile/normal.jpg` | Bundled PBR texture map | 592362 |
| `source/public/materials/granite_tile/roughness.jpg` | Bundled PBR texture map | 674755 |
| `source/public/materials/marble_01/albedo.jpg` | Bundled PBR texture map | 305029 |
| `source/public/materials/marble_01/ao.jpg` | Bundled PBR texture map | 196544 |
| `source/public/materials/marble_01/normal.jpg` | Bundled PBR texture map | 110230 |
| `source/public/materials/marble_01/roughness.jpg` | Bundled PBR texture map | 91848 |
| `source/public/materials/oak_veneer_01/albedo.jpg` | Bundled PBR texture map | 641756 |
| `source/public/materials/oak_veneer_01/ao.jpg` | Bundled PBR texture map | 437549 |
| `source/public/materials/oak_veneer_01/normal.jpg` | Bundled PBR texture map | 484844 |
| `source/public/materials/oak_veneer_01/roughness.jpg` | Bundled PBR texture map | 865194 |
| `source/public/materials/walnut_veneer/albedo.jpg` | Bundled PBR texture map | 496596 |
| `source/public/materials/walnut_veneer/ao.jpg` | Bundled PBR texture map | 466570 |
| `source/public/materials/walnut_veneer/normal.jpg` | Bundled PBR texture map | 442897 |
| `source/public/materials/walnut_veneer/roughness.jpg` | Bundled PBR texture map | 556628 |
| `source/public/materials/wood_floor/albedo.jpg` | Bundled PBR texture map | 734493 |
| `source/public/materials/wood_floor/ao.jpg` | Bundled PBR texture map | 693227 |
| `source/public/materials/wood_floor/normal.jpg` | Bundled PBR texture map | 423303 |
| `source/public/materials/wood_floor/roughness.jpg` | Bundled PBR texture map | 527754 |
| `source/supabase/migrations/20260528000000_mvp2_sessions.sql` | Database migration: tables, policies or workflow changes | 2528 |
| `source/supabase/migrations/20260529000000_product_ai_metadata.sql` | Database migration: tables, policies or workflow changes | 101 |
| `source/supabase/migrations/20260529001000_product_options.sql` | Database migration: tables, policies or workflow changes | 986 |
| `source/supabase/migrations/20261128052329_vendor_isolation.sql` | Database migration: tables, policies or workflow changes | 6366 |
| `source/supabase/migrations/20261130090000_catalogue_digitisation.sql` | Database migration: tables, policies or workflow changes | 14009 |
| `source/supabase/migrations/20261203120000_catalogue_review_and_checkpoints.sql` | Database migration: tables, policies or workflow changes | 12767 |
| `source/supabase/migrations/20261204120000_catalogue_delete_import.sql` | Database migration: tables, policies or workflow changes | 1088 |
| `source/supabase/migrations/20261204124223_estimate_worksheets.sql` | Database migration: tables, policies or workflow changes | 1625 |
| `source/supabase/migrations/20261204174038_selection_estimate_reconciliation.sql` | Database migration: tables, policies or workflow changes | 5874 |
| `source/supabase/migrations/20261205063357_catalogue_production_review.sql` | Database migration: tables, policies or workflow changes | 17148 |
| `source/supabase/migrations/20261206051851_estimate_documents.sql` | Database migration: tables, policies or workflow changes | 1919 |
| `source/supabase/migrations/20261207120000_customer_session_reliability.sql` | Database migration: tables, policies or workflow changes | 6144 |
| `source/supabase/migrations/20261207150000_session_customer_contacts.sql` | Database migration: tables, policies or workflow changes | 136 |
| `source/supabase/migrations/20261210120000_showroom_onboarding.sql` | Database migration: tables, policies or workflow changes | 1585 |
| `source/supabase/schema.sql` | Base product, session and storage schema | 8792 |
| `source/supabase/scripts/bind-legacy-vendor.sql` | Database administration script | 873 |
| `source/supabase/scripts/dry-run-vendor-isolation.sql` | Database administration script | 1785 |
| `source/tests/studio-fixtures.ts` | Focused Design Studio test/fixture | 1377 |
| `source/tests/studio-performance.spec.ts` | Focused Design Studio test/fixture | 6551 |
| `source/tests/studio-unit.spec.js` | Focused Design Studio test/fixture | 8744 |
| `source/tests/studio.e2e.spec.ts` | Supporting rendering/data path source | 13412 |

## Excluded files

| Path | Reason |
|---|---|
| `.env*` files | Secrets/environment configuration excluded; no values copied. |
| `node_modules/`, `.next/`, build output, lockfiles | Generated/dependency output excluded. |
| `output/` screenshots, PDFs, archives and binaries | Generated review artifacts are outside production source scope. |
| `public/materials/Plaster001/normal.jpg` (2,091,491 bytes) | Exceeds 2 MB binary limit. |
| `public/materials/Granite001A/albedo.jpg` (2,022,816 bytes) | Exceeds 2 MB binary limit. |
| `public/materials/Marble012/albedo.jpg` (1,220,876 bytes) etc. | Included only when each file is at most 2,000,000 bytes; see bundle. |
| GLB/GLTF room models | NOT FOUND in repository file search. |
