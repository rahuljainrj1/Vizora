# Vizora Design Studio · Task 003

[Before the upgrade](./before.png) · [After, default kitchen](../../tests/studio-reference/01-default.png)

## Existing implementation

The editor had CSS cuboids with hexadecimal fill colours, brightness filters and a fixed tilt. The repository contained PBR texture packs and Three.js, with no kitchen GLB/glTF or UV-mapped scene. Cabinets were box silhouettes with one handle and neither an inset sink nor appliance volumes. The editor had no material-scale controls, backsplash selection, reflected lighting, or shadows. CSS face count grew with each object and there was no GPU scene, asset cache, or renderer lifecycle to measure.

## Geometry and rendering

The room uses metres and individually named components across single-wall, L-shaped, and island layouts. It includes base and upper cabinetry, distinct doors and drawer fronts, side panels, recessed kickboards, brass pulls, 40 mm countertops with overhangs, an inset sink and faucet, oven and induction hob, refrigerator and hood, a framed window, and suspended and under-cabinet fixtures. Countertop pieces share metre-space UVs around the sink cutout. Surface names determine material compatibility and switching changes mesh materials in place.

Three.js uses a PMREM-filtered procedural room environment, directional daylight, hemisphere and bounce fill, point lights at luminaires, and PCF shadows. The window surround casts shadows in the daylight preset. Textured AO contributes to contact shading where available. ACES tone mapping and sRGB output handle display colour. Daylight, warm interior, and neutral showroom presets share the same material assignments. The perspective camera has damped orbit, zoom, and pan, plus a reset and main, front, cabinetry, countertop, and backsplash views. Compare captures the current finishes and lets the salesperson preview or restore them in the same viewport.

The editor imports WebGL on demand. Library cards use finish thumbnails and require no WebGL context. The renderer updates on demand, caps pixel density, reduces shadow resolution for coarse pointers, and lowers rendering resolution when orbit frames lag repeatedly. Shared leases cache textures and materials while in use, and dispose replaced maps, cancelled loads, unused materials, shadow and environment targets, and the renderer on teardown. Texture errors and missing saved catalogue references surface in the viewport with a retry action.

## Texture provenance

The demo ships the 1K JPG packs already present in `public/materials`. It uses separate albedo, normal and roughness maps, with AO for packs containing a relevant AO map. Map metadata controls physical repeat size, rotation, normal strength, and roughness. Only albedo textures use sRGB. These are CC0 demo textures, with tuned physical scale for packs whose sources do not publish dimensions. Soft sage uses a demo paint tint over the plaster maps.

| Surface | Repository packs and source |
| --- | --- |
| Cabinets and walnut worktop | [Oak Veneer 01](https://polyhaven.com/a/oak_veneer_01), [Walnut Veneer](https://polyhaven.com/a/walnut_veneer), [Black Oak Veneer](https://polyhaven.com/a/black_oak_veneer) |
| Countertop and stone backsplash | [Marble 021](https://ambientcg.com/view?id=Marble021), [Marble 012](https://ambientcg.com/view?id=Marble012), [Marble 016](https://ambientcg.com/view?id=Marble016) |
| Backsplash | [Tiles 010](https://ambientcg.com/view?id=Tiles010), [Tiles 107](https://ambientcg.com/view?id=Tiles107) |
| Floor | [Tiles 036](https://ambientcg.com/view?id=Tiles036), [Wood Floor](https://polyhaven.com/a/wood_floor), [Concrete Floor Worn 001](https://polyhaven.com/a/concrete_floor_worn_001) |
| Wall and demo paint | [Plaster 001](https://ambientcg.com/view?id=Plaster001) |

## Catalogue fidelity and persistence

Design Studio owns selected references, camera and lighting presets, and workspace-scoped browser persistence. Product Assets owns validated material metadata and adapts the existing authenticated Catalogue API. Catalogue owns product, variant, texture asset, brand, SKU and active status. Rendering receives compatible assets from the studio and handles geometry, lighting, material assignment and GPU resources.

The selector separates prepared catalogue assets from demo finishes. A catalogue product with no eligible texture shows **Requires texture preparation**. The albedo asset must be an approved `seamless_texture` with `asset_metadata.textureStatus` set to `ready`, a compatible surface in `asset_metadata.surfaces`, and `asset_metadata.studioMaterial` with the real `metres: [width, height]` and `roughness`. Use an optional `variantId` to bind a variant. Optional `maps` entries for `normal`, `roughness`, `ao`, `metalness`, and `height` point to the IDs of ready, compatible texture assets on the same product. Normal maps use the OpenGL convention. Optional `relief`, `rotation` in radians, and `metalness` tune material response. Use new asset IDs for revised manufacturer textures so existing design references retain their meaning.

Applying a catalogue finish revalidates the product, variant and asset against the active Catalogue API. The saved design stores their IDs, the design and surface IDs, the selection timestamp, and product details. IndexedDB keeps a copy of the decoded-image source files and material settings per selection, so catalogue edits, archival and expired signed URLs do not alter saved finishes. Existing reference-only selections still resolve through Catalogue and display an unavailable state if their source is withdrawn. Designs and snapshots are scoped to the showroom and browser profile. Clearing browser data removes those local copies.

## Performance measurements

The benchmark uses Chrome 158 on an Apple M2 Mac with ANGLE Metal, the development server, default island kitchen, and continuous scripted orbit after textures and shaders loaded. It records animation-frame timestamps for actual render callbacks for about 2.6 seconds per run. Each profile is an independent browser context.

| Profile | Browser viewport | Measured canvas | Average during orbit | Frame interval, p95 |
| --- | --- | --- | --- | --- |
| Desktop, DPR 1 | 1440 × 960 | 1120 × 714 | ~60 FPS | ~16.7 ms |
| Touch tablet emulation, DPR 2 | 1024 × 768 | 880 × 652 | ~60 FPS | ~16.8 ms |

These measurements cover the M2 host. Physical tablet GPUs and Safari remain unmeasured. The default scene references 17 local texture maps totalling 10.5 MiB before HTTP caching. Those files dominate cold-load asset transfer.

## Visual regression references

The reference viewport is 1440 × 960 at DPR 1 with a 1120 × 714 capture, the same island geometry and main camera throughout. Preset lighting changes only for the final three combinations.

| Reference | Configuration |
| --- | --- |
| [Default](../../tests/studio-reference/01-default.png) | Natural oak, ivory stone, subway tile, stone tile floor |
| [Natural oak](../../tests/studio-reference/02-natural-oak.png) | Natural oak with timber flooring |
| [Walnut](../../tests/studio-reference/03-walnut.png) | Walnut with the same timber flooring |
| [White marble](../../tests/studio-reference/04-white-marble.png) | Oak cabinetry and white marble countertop |
| [Dark stone](../../tests/studio-reference/05-dark-stone.png) | Oak cabinetry and dark marble countertop |
| [White tile](../../tests/studio-reference/06-white-tile.png) | White square backsplash |
| [Combined](../../tests/studio-reference/07-combined.png) | Walnut, white marble, square tile and timber floor under neutral showroom light |
| [Warm](../../tests/studio-reference/08-warm.png) | Same combination under warm interior light |
| [Daylight](../../tests/studio-reference/09-daylight.png) | Same combination under natural daylight |

Verification passed with 11 Studio tests, including all nine screenshot comparisons, five existing catalogue tests, TypeScript and ESLint. Run `npm run test:studio` to compare against the committed references. Compare on a matching Chrome/GPU profile when investigating small rasterisation differences. The test uses a dev-only fixture that mounts the real editor with isolated browser storage and mocks the catalogue response for product identity tests. The signed-in workspace route was also checked manually. The checked workspace returned no products in the tested cabinet and worktop catalogue categories.

## Production assets and remaining limitations

The kitchen is an interactive material visualisation. The modelled appliances, room surround, and window outlook are generic. Reflections come from a procedural environment and AO maps, without scene-wide indirect light or reflections of the actual kitchen. Full slabs repeat, and the current model omits product-specific edge profiles, tile edge depth and per-board veneer variation.

Commercial validation requires colour-calibrated manufacturer texture sets and measurements for each approved SKU and variant, plus artwork or scan rights and showroom sign-off against physical samples. Large stone slabs need full-slab albedo and scale, with matching roughness or normal data where available, and supplier seam and edge specifications. Production geometry should use dimensionally reviewed appliance, fixture and cabinet models, with separate renderable and swappable nodes, real-world units, correct pivots and metre-scale UVs. A licensed, calibrated interior HDRI or authored light rig would improve reflection and exposure fidelity. GPU-compressed textures and lower-resolution mobile derivatives would reduce cold-load transfer and decoded memory. Production testing also needs real tablet browsers and device-specific memory and frame-time captures.
