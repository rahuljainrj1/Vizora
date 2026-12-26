# Gallery source notes

The gallery is a visual preview. It is not an installation plan, a certified safety system or manufacturer CAD. Dimensions below are millimetres. PDF page numbers count the cover.

| PDF | Page | Parent | Overall section | Glass shown | Bracket | Cover | Full cap | Slotted cap |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| core-railing-catalogue.pdf | 3 | CBP-01 | 68 × 103 | 12 | CBP 01 BRT | CBP 01 Cover | CBP 01 EC Bottom | CBP 01 EC Slotted |
| aluminium-railing.pdf | 6 | BRCV 63100 | 68.8 × 103 | 12 | BR 63100 | SC 63100 | EC 63100 F | EC 63100 SL |
| aluminium-railing.pdf | 7 | BRCV 82100 | 84.5 × 101.5 | 15 | BR 82100 | SC 82100 | EC 82100 F | EC 82100 SL |

The gallery shows the 70 mm version of the CORE bracket. The 63100 page permits 10–12 mm glass and the 82100 page permits 12–15 mm. The scene uses the thicker option in each case. Cover and cap profiles follow the printed sections. Extrusion wall thicknesses, clamp internals, fasteners, end-cap holes, finishes, panel spacing, handrail size and placement are illustrative. The glass uses stochastic transparency.

The local library is defined in `lib/kitchen-rendering/railings.js`. The editor saves the system and spare with the design. The approved product picker reads the current workspace through `/api/design-studio/railings`. The API checks active products against published candidate product IDs within each of the two source documents. The design stores the product UUID, SKU and source document ID. An active record with no source document is marked standalone when its BRCV code matches a pending code. That match does not approve the pending record.

For CORE handrail tables, the service groups parts by a unique printed family code on the same page and document. An explicit parent takes precedence. Products without a reconstructed profile use the signed image from the active product endpoint. Saved options contain design values and local thumbnails. Signed image URLs are never stored with a design.

The separate 3D catalogue references menu allows visual study of unpublished items. Only unique matches from a published document are linked automatically. The catalogue is read-only in Studio.

## CC0 assets from Poly Haven

- [Potted Plant 01](https://polyhaven.com/a/potted_plant_01) by Rico Cilliers. Original glTF and 1K material set in `public/models/plant`.
- [Stone Wall 02](https://polyhaven.com/a/stone_wall_02) photographed by Charlotte Baglioni and processed by Dario Barresi. The 2 m square material uses the diffuse, OpenGL normal, roughness and ambient occlusion maps in `public/materials/stone_wall_02`.
- [Poly Haven Studio](https://polyhaven.com/a/poly_haven_studio) by Greg Zaal. The renderer retains the original HDR radiance for Photo Mode and generates a filtered environment for editing.

All assets are served locally. [Licence](https://creativecommons.org/publicdomain/zero/1.0/)
