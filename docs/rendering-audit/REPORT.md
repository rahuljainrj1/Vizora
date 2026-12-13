# Vizora Design Studio rendering pipeline audit

Read-only source audit. Claims below cite repository paths and line ranges; the source bundle is under `source/`. Line references point to the original repository files.

## A. Stack

- Rendering is direct Three.js WebGL: `three` is declared as `^0.187.0`, and the renderer imports `three` and its addons directly. No `@react-three/fiber` or Babylon dependency appears in `package.json`. Evidence: `package.json:25-49`; `lib/kitchen-rendering/viewport.js:1-8,41-42`.
- Addons in the renderer: `HDRLoader`, `OrbitControls`, `RectAreaLightUniformsLib`, `RoomEnvironment`, `RoundedBoxGeometry`, and postprocessing `EffectComposer`, `RenderPass`, `GTAOPass`, `SMAAPass`, `OutputPass`. Evidence: `lib/kitchen-rendering/viewport.js:1-8`; `lib/kitchen-rendering/geometry.js:1-2`; `lib/kitchen-rendering/postprocessing.js:1-5`.
- Catalogue textures use Three `TextureLoader`; photo input calls OpenAI Responses to estimate box geometry, not a photorealistic image renderer. Evidence: `lib/kitchen-rendering/surface-materials.js:7-8`; `app/api/design-studio/photo-layout/route.ts:37-70`.

## B. End-to-end data flow

```text
Product + product_images rows
  -> authenticated /api/catalogue/active (studio=true)
  -> CatalogueProduct with compatible surfaces, assets, variants
  -> filter for active product + compatible surface + seamless_texture + textureStatus=ready + valid studioMaterial JSON
  -> asset URL as albedo + linked asset UUIDs as optional PBR maps
  -> MaterialAsset (maps, metres, rotation, roughness, metalness, relief, identity)
  -> salesperson applies; all map URLs are fetched and frozen as data URLs into IndexedDB
  -> design saves product/material IDs + snapshot metadata in workspace-scoped localStorage
  -> editor resolves saved snapshot (or refetches legacy selection) and mounts Three material
  -> surface name arrays receive assigned MeshStandardMaterial / MeshPhysicalMaterial
```

Evidence: API route and service: `app/api/catalogue/active/route.ts:6-23`, `lib/catalogue/service.ts` (included; see method `catalogueProducts`); filtering/conversion: `lib/product-assets/catalogue-materials.ts:18-63`; selection snapshot creation and restore: `components/design-studio/material-snapshots.ts:5-83`; local design persistence: `components/design-studio/design-storage.ts:7-56`; renderer assignment: `components/design-studio/kitchen-viewport.tsx:35-76`, `lib/kitchen-rendering/surface-materials.js:239-279`.

Catalogue product photographs and material samples can appear in the browse list, but they do not themselves become a runtime finish: only `seamless_texture` with ready metadata qualifies. Evidence: `components/design-studio/catalogue-finishes.tsx:86-120`; `lib/product-assets/catalogue-materials.ts:18-30`.

## C. Material fidelity

- The validated material contract supports albedo (required), normal, roughness, AO, metalness and height URLs; it also carries `metres`, `rotation`, `roughness`, `metalness`, and `relief`. Evidence: `lib/product-assets/materials.ts:17-54`.
- Runtime binds albedo→`map`, normal→`normalMap`, roughness→`roughnessMap`, metalness→`metalnessMap`, AO→`aoMap`, and height→`bumpMap`. Height therefore drives bump mapping, not geometric displacement. Evidence: `lib/kitchen-rendering/surface-materials.js:3-6,164-177`.
- All provided maps are loaded; albedo is marked sRGB and non-color maps use `NoColorSpace`. UVs repeat at inverse metres-per-texture values; rotation is applied and wrapping is repeat. Evidence: `lib/kitchen-rendering/surface-materials.js:178-193`.
- Texture format/resolution: local demo files inspected are JPEG. Exact image dimensions for every texture and live catalogue texture format/resolution are UNKNOWN; the runtime contract does not validate dimensions or format. The catalogue asset metadata type has optional width, height, and format. Evidence: `lib/product-assets/materials.ts:63-73`; `lib/catalogue/types.ts:18-27`.
- Per-panel variation exists for cabinet UV offsets/rotation and dual UV channels; runtime can detect veneer grain direction from a 64×64 sample. Shader noise varies broad surface roughness/albedo; tile atlas cells can be reordered; glazed tile variation/grout relief is shader-generated. Evidence: `lib/kitchen-rendering/geometry.js:104-125`; `lib/kitchen-rendering/surface-materials.js:12-97,99-161,184-197`.
- Database texture/material fields live inside JSON metadata on `product_images`: `asset_type`, `asset_metadata`; texture workflow uses `textureStatus`, `surfaces`, `studioMaterial` values (`metres`, `rotation`, `roughness`, `metalness`, `relief`, map role→asset UUID, optional variant UUID). The SQL schema permits JSON, not typed columns or constraints for each PBR value. Evidence: `supabase/migrations/20261130090000_catalogue_digitisation.sql:47-50`; `lib/product-assets/catalogue-materials.ts:8-12`.
- There is no displacement map binding. Catalogue schema allows height but no displacement role. Evidence: `lib/product-assets/materials.ts:32-39`; `lib/kitchen-rendering/surface-materials.js:3-6`.

## D. Lighting and environment

- Renderer: antialias true, opaque canvas, sRGB output, Neutral tone mapping; shadow map enabled with PCF; shadow map size 2048 desktop / 1024 coarse pointer, `autoUpdate=false`, key-light shadow camera configured in source. Evidence: `lib/kitchen-rendering/viewport.js:41-43,79-98`.
- Initial environment is Three `RoomEnvironment` converted by PMREM. Then `/environments/poly_haven_studio_1k.hdr` is loaded, its RGB channels are replaced with luminance (neutralized), PMREM-filtered, and assigned as scene environment. If the file load fails, procedural environment stays. Evidence: `lib/kitchen-rendering/viewport.js:83-89,128-153`.
- Lights include directional key and bounce, rectangular window light, hemisphere fill, floor bounce, optional area bounce/cove and spot lamps. Preset values are hard-coded for `daylight`, `warm`, and `showroom`; labels are Natural daylight, Warm interior, Neutral showroom. Evidence: `lib/kitchen-rendering/viewport.js:30-34,95-127,290-315`; `components/design-studio/designs.ts:18-22`.
- AO is GTAO (`radius .30`, `thickness .13`, 8 samples, blend intensity .53) plus SMAA on desktop with `EXT_color_buffer_float`; unavailable extension or non-desktop skips this composer. Evidence: `lib/kitchen-rendering/postprocessing.js:7-29`; `lib/kitchen-rendering/viewport.js:176-184`.
- No externally authored room HDRI set or per-product lighting calibration was found. NOT FOUND outside the single bundled HDR path and procedural room environment above.

## E. Scene geometry

- No GLB/GLTF model files were found under `public/` or elsewhere in the enumerated repo file search. Scenes are procedural Three geometry: three preset layouts and a photo-estimated room made from box parts. Evidence: `lib/kitchen-rendering/geometry.js:250-303,367-390,593-651`; `lib/kitchen-rendering/photo-layout.ts:5-31`.
- Preset room/kitchen dimensions, cabinet modules, window, fixtures and details are source-coded. Surface assignment is by explicit surface arrays (`cabinet`, `worktop`, `backsplash`, `floor`, `wall`), not imported model tags. Evidence: `lib/kitchen-rendering/geometry.js:254-288,312-369,597-625`.
- Procedural presets have cabinet doors/drawers, 2.5 mm face gap, handles in non-reference variants, recessed kickboards/skirting, counter sink/hob/appliances, and rounded boxes with bevel radius capped at 3 mm. Evidence: `lib/kitchen-rendering/geometry.js:127-150,305-365,372-390`; photo model adds skirting/window rails and shallow rounded parts. Evidence: `lib/kitchen-rendering/geometry.js:623-650`.
- Photo geometry is inferred from 1–4 user photos into at most 90 axis-aligned parts, not reconstructed meshes or preserved source imagery. Evidence: `app/api/design-studio/photo-layout/route.ts:6-14,29-70`; `lib/kitchen-rendering/photo-layout.ts:5-22`.

## F. Performance

- Render scheduling is invalidation-driven via `requestAnimationFrame`, including OrbitControls changes and texture completion; damping updates continue frames until settled. Evidence: `lib/kitchen-rendering/viewport.js:156-176,247-273`.
- Pixel ratio is capped at 1.5 (1.25 coarse pointer), with a quality scale reduced toward 0.7 after slow interactive frames. Evidence: `lib/kitchen-rendering/viewport.js:173-176,247-255`.
- Desktop means width ≥1025 px and fine pointer for postprocessing. Texture anisotropy capped at 8 generally, floor 8 coarse/16 desktop. Evidence: `lib/kitchen-rendering/viewport.js:173-174,277-280`; `lib/kitchen-rendering/surface-materials.js:169-193`.
- Texture memory totals, measured load times, GPU budgets, device-specific benchmarks and low-end browser support matrix: UNKNOWN; no runtime telemetry was examined. A performance spec exists: `tests/studio-performance.spec.ts` (bundled), but it does not establish production-user load-time measurements.

## G. Output and sharing

- The Design Studio has no screenshot/export call in its renderer/editor path found in the inspected files. NOT FOUND in `components/design-studio/` and `lib/kitchen-rendering/`.
- Photo-layout endpoint returns room/finish JSON; it does not return a rendered image. Evidence: `app/api/design-studio/photo-layout/route.ts:62-70`.
- The product offers separate catalogue/session sharing and estimates/PDF functionality, but those are based on product selections and do not persist/render Design Studio geometry or finish assignments. Session shares use session records and tokens; estimate services/document routes use selections. Evidence: `supabase/schema.sql:104-141`; `app/api/sessions/[id]/public-access/route.ts` and `lib/estimates/selection-source.ts` (bundled). A shared Design Studio URL/customer view: NOT FOUND.

## H. Authoring workflow

- User opens Design Studio, creates a design from 1–4 photos (default path) or a preset layout; photo mode compresses photos and calls the layout API. Evidence: `components/design-studio/design-library.tsx:20-103`; `components/design-studio/designs.ts:10-16`.
- In editor, salesperson selects a surface, switches between Demo finishes and Catalogue, chooses an available finish, adjusts camera/lighting, compares the current state with original finishes, then saves to browser localStorage. Evidence: `components/design-studio/design-editor.tsx:42-94,100-156,180-224`; `components/design-studio/design-storage.ts:24-56`.
- “Catalogue” only shows studio-ready seamless textures. A product photograph or material sample without a prepared texture is not applicable. The current import/review workflow defaults extracted images to photographs; manual extra images are marked `textureStatus: unprepared`. Evidence: `lib/product-assets/catalogue-materials.ts:18-30`; `supabase/migrations/20261130090000_catalogue_digitisation.sql:47-50`; `supabase/migrations/20261205063357_catalogue_production_review.sql:233-249`.
- Demo/Test content is explicit: four sample designs (`Oak Corner Kitchen`, `Sage Corner Kitchen`, `Oak Island Kitchen`, `Charcoal Single Wall`) are always appended when absent. Evidence: `components/design-studio/designs.ts:103-108`; `components/design-studio/design-storage.ts:37-49`. `Studio Test` literal: NOT FOUND in the Design Studio source scanned.
- Product→surface mapping is declared by catalogue asset `surfaces` metadata and product `compatibleSurfaces`, then cross-checked by Studio code; worktop maps to API name `countertop`. Evidence: `lib/product-assets/catalogue-materials.ts:14-27`.

## I. Data readiness

- Number of actual products with complete material assets: UNKNOWN. There is no committed seed of ready seamless textures observed in the SQL migrations, and no production database query was run. The local runtime DB environment was not verified and `.env*` contents are excluded.
- Exact SQL for the current migrated schema (counts per vendor and total; one qualifying albedo ready texture plus valid required metadata and valid links for any optional maps):

```sql
with ready_assets as (
  select a.id, a.product_id, a.vendor_id, a.asset_metadata
  from public.product_images a
  where a.asset_type = 'seamless_texture'
    and a.asset_metadata->>'textureStatus' = 'ready'
    and nullif(a.public_url, '') is not null
    and jsonb_typeof(a.asset_metadata->'surfaces') = 'array'
    and jsonb_typeof(a.asset_metadata->'studioMaterial') = 'object'
    and (a.asset_metadata->'studioMaterial' ?& array['metres','roughness','metalness'])
    and jsonb_typeof(a.asset_metadata->'studioMaterial'->'metres') = 'array'
    and jsonb_array_length(a.asset_metadata->'studioMaterial'->'metres') = 2
), usable as (
  select distinct p.id product_id, p.vendor_id
  from public.products p
  join ready_assets a on a.product_id = p.id
  cross join lateral jsonb_array_elements_text(a.asset_metadata->'surfaces') s(surface)
  where p.status = 'active'
    and exists (
      select 1 from unnest(coalesce((p.catalogue_attributes->'compatibleSurfaces')::text[],'{}'::text[])) x
      where x = s.surface
    )
    and coalesce(a.asset_metadata->'studioMaterial'->>'roughness','') ~ '^([0-9]*[.])?[0-9]+$'
    and coalesce(a.asset_metadata->'studioMaterial'->>'metalness','') ~ '^([0-9]*[.])?[0-9]+$'
)
select vendor_id, count(distinct product_id) as products_with_ready_material_asset
from usable group by vendor_id
union all
select null::uuid, count(distinct product_id) from usable;
```

Note: `compatibleSurfaces` is derived from category names by `categorySurfaces` in `lib/catalogue/service.ts:15-24,66-73` and `lib/catalogue/model.mjs`; the SQL above intentionally omits that derived compatibility condition and counts products with any ready texture asset, grouped by tenant. To count per surface, use the metadata `surfaces` array. Map IDs are resolved in TypeScript and must be checked for same product/surface and non-self references as `lib/product-assets/catalogue-materials.ts:34-39` specifies.

## J. Known issues and tests

- TODO: editor notes duplicated controls/tokens in a TODO comment. Evidence: `components/design-studio/design-editor.tsx:21-23`.
- Studio catalogue loader logs `console.log` and `console.table` for every returned product page; selection capture also logs product/material properties. Evidence: `lib/product-assets/catalogue-materials.ts:72-78`; `components/design-studio/material-snapshots.ts:50-56`.
- `webglcontextrestored` reports unavailable rather than reconstructing the renderer in the event handler. Evidence: `lib/kitchen-rendering/viewport.js:284-290`.
- Legacy catalogue selection without a snapshot refetches current active catalogue data; frozen selection with snapshot reads IndexedDB data URL copies. Evidence: `components/design-studio/material-snapshots.ts:66-83`.
- Focused tests exist for material schema/assignment, e2e apply/save and performance. Evidence: `tests/studio-unit.spec.js`, `tests/studio.e2e.spec.ts`, `tests/studio-performance.spec.ts`. Test execution was not requested or run. Other renderer TODO/FIXME markers found by targeted search: the duplicate-controls TODO above; no other explicit TODO/FIXME in the rendering modules inspected.

## Scope limitations

This audit read the bundled Design Studio, renderer, material, API/data, migration, session/export and focused-test files. It did not inspect all unrelated application files, the live Supabase instance, the runtime browser console, or real salesperson sessions. Those areas remain UNKNOWN rather than assumed.
