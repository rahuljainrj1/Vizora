import { systems } from "@/lib/kitchen-rendering/railings";
import { z } from "zod";
import { photoFinishSchema, photoRoomSchema } from "@/lib/kitchen-rendering/photo-layout";
import {
  backsplashFinishes, cabinetFinishes, catalogueReferenceSchema, floorFinishes, wallFinish, worktopFinishes,
} from "@/lib/product-assets/materials";

export const studioHref = "/design-studio";
export const editorHref = (id: string) => `${studioHref}/editor/${encodeURIComponent(id)}`;

export const layouts = {
  straight: "Single wall",
  corner: "L-shaped",
  island: "With island",
  gallery: "Gallery railing",
};

export const photoLayoutLabel = "Generated from photos";

export const lightingPresets = {
  daylight: "Natural daylight",
  warm: "Warm interior",
  showroom: "Neutral showroom",
};

export const cameraPresets = {
  main: "Main kitchen",
  front: "Front",
  cabinet: "Cabinet detail",
  worktop: "Countertop detail",
  backsplash: "Backsplash detail",
};

export const designSetupSchema = z.object({
  name: z.string().trim().min(1, "Enter a design name.").max(80),
  layout: z.enum(["straight", "corner", "island", "gallery", "photos"]),
});

export const finishGroups = {
  cabinet: { label: "Cabinets", finishes: cabinetFinishes },
  worktop: { label: "Worktop", finishes: worktopFinishes },
  backsplash: { label: "Backsplash", finishes: backsplashFinishes },
  floor: { label: "Floor", finishes: floorFinishes },
  wall: { label: "Walls", finishes: { plaster: wallFinish } },
};

export type FinishField = keyof typeof finishGroups;
export const finishFields = ["cabinet", "worktop", "backsplash", "floor", "wall"] as const;
export const lightingSchema = z.enum(["daylight", "warm", "showroom"]);
export const cameraSchema = z.enum(["main", "front", "cabinet", "worktop", "backsplash"]);

export const catalogueSelectionSchema = catalogueReferenceSchema.extend({
  snapshot: z.object({
    id: z.uuid(),
    designId: z.string(),
    surfaceId: z.enum(finishFields),
    selectedAt: z.iso.datetime(),
    name: z.string(),
    sku: z.string(),
    variant: z.string().nullable(),
    brand: z.string().nullable(),
    collection: z.string().nullable(),
    manufacturer: z.string().nullable(),
    description: z.string().nullable(),
    dimensions: z.string().nullable(),
    material: z.string().nullable(),
    finish: z.string().nullable(),
  }).optional(),
});

export type CatalogueSelection = z.infer<typeof catalogueSelectionSchema>;

const configurationSchema = designSetupSchema.extend({
  preview:z.string().max(50000).regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/).optional(),
  railProduct:z.object({id:z.uuid(),sku:z.string(),documentId:z.uuid().nullable(),photoOnly:z.boolean()}).optional(),
  id: z.string(),
  cabinet: photoFinishSchema.shape.cabinet,
  worktop: photoFinishSchema.shape.worktop,
  railing: z.enum(["CBP-01","BRCV 63100","BRCV 82100"]).optional(),
  spare: z.string().optional(),
  backsplash: z.union([photoFinishSchema.shape.backsplash, z.literal("masonry")]).default("subway"),
  floor: photoFinishSchema.shape.floor,
  wall: z.literal("plaster").default("plaster"),
  lighting: lightingSchema.default("daylight"),
  camera: cameraSchema.default("main"),
  room: photoRoomSchema.optional(),
  catalogue: z.partialRecord(z.enum(finishFields), catalogueSelectionSchema).optional(),
}).refine(({ layout, room }) => (layout === "photos") === !!room, "A photo design requires a generated room.")
  .refine(({railing, spare}) => !spare || systems[railing ?? "CBP-01"].parts.includes(spare), "Unknown railing component");

export const designSchema = configurationSchema.safeExtend({
  options: z.array(configurationSchema).max(4).optional(),
});

export type KitchenDesign = z.infer<typeof designSchema>;

export function layoutLabel(layout: KitchenDesign["layout"]) {
  return layout === "photos" ? photoLayoutLabel : layouts[layout];
}

export function selectFinish(design: KitchenDesign, field: FinishField, id: string) {
  const selection = designSchema.shape[field].safeParse(id);
  if (!selection.success) return design;
  if (!design.catalogue?.[field]) return { ...design, [field]: selection.data };
  const catalogue = { ...design.catalogue };
  delete catalogue[field];
  return { ...design, [field]: selection.data, catalogue };
}

export const defaultFinishes = {
  cabinet: "oak", worktop: "quartz", backsplash: "subway", floor: "limestone", wall: "plaster",
} as const;

export const sampleDesigns = [
  { id: "oak-corner", name: "Oak Corner Kitchen", layout: "corner", cabinet: "oak", worktop: "quartz", floor: "timber" },
  { id: "sage-corner", name: "Sage Corner Kitchen", layout: "corner", cabinet: "sage", worktop: "quartz", floor: "limestone" },
  { id: "oak-island", name: "Oak Island Kitchen", layout: "island", cabinet: "oak", worktop: "quartz", floor: "limestone" },
  { id: "charcoal-wall", name: "Charcoal Single Wall", layout: "straight", cabinet: "charcoal", worktop: "walnut", floor: "timber" },
].map((design) => designSchema.parse(design));


export function viewLabels(layout: KitchenDesign["layout"], spare?: string) {
  if (layout === "gallery" && spare) return {
    main: "Part detail", front: "Section", cabinet: "Side", worktop: "Reverse", backsplash: "Top",
  };
  return layout === "gallery" ? {
    main: "Gallery", front: "Front", cabinet: "Handrail", worktop: "Base channel", backsplash: "Glass panels",
  } : cameraPresets;
}

export function surfaceLabel(layout: KitchenDesign["layout"], field: FinishField) {
  if (layout === "gallery") return {
    cabinet: "Battens", worktop: "Landing", backsplash: "Feature wall", floor: "Floor", wall: "Walls",
  }[field];
  return finishGroups[field].label;
}
