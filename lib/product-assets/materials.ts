import { z } from "zod";

export const surfaceSchema = z.enum(["cabinet", "worktop", "backsplash", "floor", "wall"]);
export type Surface = z.infer<typeof surfaceSchema>;

const textureUrl = z.union([
  z.string().regex(/^\/api\/session\/(?:[a-f0-9]{20}|[a-f0-9]{32})\/media\/[a-f0-9-]{36}$/i),
  z.string().regex(/^\/materials\/[\w/-]+\.\w+$/),
  z.url({ protocol: /^https?$/ }),
]);
const scale = z.number().finite().positive();
// Normalized image coordinates, measured from the top-left of the source.
export const sampleCropSchema=z.tuple([z.number().min(0),z.number().min(0),z.number().min(.04),z.number().min(.04)])
  .refine(([x,y,w,h])=>x+w<=1&&y+h<=1);
export type SampleCrop=z.infer<typeof sampleCropSchema>;
export const catalogueReferenceSchema = z.object({
  materialId: z.uuid(),
  crop: sampleCropSchema.optional(),
  productId: z.uuid(),
  variantId: z.uuid().optional(),
});
export type CatalogueReference = z.infer<typeof catalogueReferenceSchema>;
export const texturePropertiesSchema = z.object({
  metres: z.tuple([scale, scale]),
  rotation: z.number().finite(),
  roughness: z.number().min(0).max(1),
  metalness: z.number().min(0).max(1),
  relief: z.number().min(0).max(2),
});

export const materialAssetSchema = texturePropertiesSchema.extend({
  id: z.string().min(1),
  label: z.string().min(1),
  category: z.string().min(1),
  finish: z.string().min(1),
  surfaces: z.array(surfaceSchema).min(1),
  source: z.string().min(1),
  crop: sampleCropSchema.optional(),
  maps: z.object({
    albedo: textureUrl,
    normal: textureUrl.optional(),
    roughness: textureUrl.optional(),
    ao: textureUrl.optional(),
    metalness: textureUrl.optional(),
    height: textureUrl.optional(),
  }),
  tint: z.string().regex(/^#[\da-f]{6}$/i).optional(),
  identity: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("demo") }),
    z.object({
      kind: z.literal("catalogue"),
      productId: z.string().min(1),
      variantId: z.string().min(1).optional(),
      brand: z.string().min(1).optional(),
      sku: z.string().min(1).optional(),
      collection: z.string().min(1).optional(),
    }),
  ]),
}).refine((asset) => asset.identity.kind === "demo" || !asset.tint, {
  message: "Catalogue albedo cannot be tinted",
});

export type MaterialAsset = z.infer<typeof materialAssetSchema>;

function demo(
  id: string, label: string, category: string, finish: string, surfaces: Surface[],
  directory: string, metres: [number, number], roughness: number, relief: number,
  options: { ao?: boolean; tint?: string; rotation?: number } = {},
) {
  const url = (map: string) => `/materials/${directory}/${map}.jpg`;
  return materialAssetSchema.parse({
    id, label, category, finish, surfaces, metres, roughness, relief,
    rotation: options.rotation ?? 0,
    tint: options.tint,
    metalness: 0,
    source: directory,
    maps: {
      albedo: url("albedo"), normal: url("normal"), roughness: url("roughness"),
      ao: options.ao ? url("ao") : undefined,
    },
    identity: { kind: "demo" },
  });
}

export const cabinetFinishes = {
  oak: demo("oak", "Natural oak", "Wood veneer", "Satin", ["cabinet"], "oak_veneer_01", [1.8, 1.8], 0.9, 0.22, { ao: true }),
  walnut: demo("walnut", "Walnut", "Wood veneer", "Satin", ["cabinet", "worktop"], "walnut_veneer", [1.8, 1.8], 0.9, 0.22, { ao: true }),
  sage: demo("sage", "Soft sage", "Paint", "Matte", ["cabinet"], "Plaster001", [1, 1], 1, 0.1, { tint: "#91a489" }),
  charcoal: demo("charcoal", "Charcoal oak", "Wood veneer", "Satin", ["cabinet"], "black_oak_veneer", [1, 1], 0.95, 0.23, { ao: true }),
};

export const worktopFinishes = {
  quartz: demo("quartz", "Ivory stone", "Stone", "Honed", ["worktop"], "Marble021", [2, 2], 1, 0.11),
  marble: demo("marble", "White marble", "Stone", "Polished", ["worktop", "backsplash"], "Marble012", [2, 2], 0.8, 0.08),
  stone: demo("stone", "Dark marble", "Stone", "Honed", ["worktop"], "Marble016", [2, 2], 1, 0.12),
  walnut: cabinetFinishes.walnut,
};

export const floorFinishes = {
  limestone: demo("limestone", "Warm stone tile", "Stone tile", "Matte", ["floor"], "Tiles036", [1.8, 1.8], 1, 0.34),
  timber: demo("timber", "Timber planks", "Wood", "Satin", ["floor"], "wood_floor", [1.7, 1.7], 1, 0.3, { ao: true }),
  concrete: demo("concrete", "Cool concrete", "Concrete", "Matte", ["floor"], "concrete_floor_worn_001", [3, 3], 1, 0.27, { ao: true }),
};

export const backsplashFinishes = {
  masonry: demo("masonry", "Stone wall", "Stone", "Natural", ["backsplash"], "stone_wall_02", [2, 2], 0.94, 0.87, { ao: true }),
  subway: demo("subway", "White subway tile", "Ceramic", "Glazed", ["backsplash"], "Tiles010", [1, 1], 0.82, 0.62, { ao: true }),
  ceramic: demo("ceramic", "White square tile", "Ceramic", "Glazed", ["backsplash"], "Tiles107", [1, 1], 0.9, 0.55, { ao: true }),
  marble: worktopFinishes.marble,
};

export const wallFinish = demo("plaster", "Warm plaster", "Plaster", "Matte", ["wall"], "Plaster001", [1.2, 1.2], 1, 0.25);

const previews=new WeakMap<MaterialAsset,MaterialAsset>();
export function previewMaterial(asset:MaterialAsset){
  if(asset.identity.kind!=="demo")return asset;
  let preview=previews.get(asset);
  if(!preview){
    const maps={...asset.maps};
    for(const key of Object.keys(maps) as (keyof typeof maps)[]){
      const url=maps[key];
      if(url)maps[key]=url.replace("/materials/","/materials/preview/").replace(/\.jpg$/,".webp");
    }
    preview={...asset,maps};
    previews.set(asset,preview);
  }
  return preview;
}

export function supportsSurface(asset: MaterialAsset, surface: Surface) {
  return asset.surfaces.includes(surface);
}
