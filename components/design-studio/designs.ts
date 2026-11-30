import { z } from "zod";

export const studioHref = "/design-studio";
export const editorHref = (id: string) => `${studioHref}/editor/${encodeURIComponent(id)}`;

export const layouts = {
  straight: "Single wall",
  corner: "L-shaped",
  island: "With island",
};

export const cabinetFinishes = {
  oak: { label: "Natural oak", color: "#ba8c61" },
  sage: { label: "Soft sage", color: "#819080" },
  charcoal: { label: "Charcoal", color: "#4e5455" },
};

export const worktopFinishes = {
  quartz: { label: "Ivory quartz", color: "#ece6da" },
  stone: { label: "Grey stone", color: "#989695" },
  walnut: { label: "Walnut", color: "#79543c" },
};

export const floorFinishes = {
  limestone: { label: "Warm limestone", color: "#d5c9b8" },
  timber: { label: "Honey oak", color: "#b89875" },
  concrete: { label: "Cool concrete", color: "#b9bec0" },
};

const layoutSchema = z.enum(["straight", "corner", "island"]);
export const designSetupSchema = z.object({
  name: z.string().trim().min(1, "Enter a design name.").max(80),
  layout: layoutSchema,
});

export const designSchema = designSetupSchema.extend({
  id: z.string(),
  cabinet: z.enum(["oak", "sage", "charcoal"]),
  worktop: z.enum(["quartz", "stone", "walnut"]),
  floor: z.enum(["limestone", "timber", "concrete"]),
});

export type KitchenDesign = z.infer<typeof designSchema>;

export const sampleDesigns: KitchenDesign[] = [
  { id: "sage-corner", name: "Sage Corner Kitchen", layout: "corner", cabinet: "sage", worktop: "quartz", floor: "limestone" },
  { id: "oak-island", name: "Oak Island Kitchen", layout: "island", cabinet: "oak", worktop: "stone", floor: "concrete" },
  { id: "charcoal-wall", name: "Charcoal Single Wall", layout: "straight", cabinet: "charcoal", worktop: "walnut", floor: "timber" },
];
