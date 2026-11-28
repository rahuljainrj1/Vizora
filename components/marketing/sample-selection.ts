import type { CollaborativeSessionBundle, SharedProduct } from "@/lib/types";

export const demoSelectionPath = "/demo/selection";

const category = { id: "cabinet-finishes", name: "Cabinet door finishes" };

const products = [
  { id: "oak", sku: "CAB-101", name: "Natural Oak Shaker", material_type: "White oak", finish_color: "Natural matte", description: "A recessed-panel door with visible oak grain." },
  { id: "olive", sku: "CAB-102", name: "Olive Shaker", material_type: "Painted MDF", finish_color: "Satin olive", description: "A recessed-panel door in a muted olive finish." },
  { id: "walnut", sku: "CAB-103", name: "Walnut Slab", material_type: "Walnut veneer", finish_color: "Warm satin", description: "A flat-front door with a clean edge and warm grain." },
].map((product): SharedProduct => ({
  ...product,
  category_id: category.id,
  tags: [],
  images: [{ public_url: `/showroom/${product.id}.webp`, alt_text: product.name + " cabinet door", is_primary: true }],
}));

export const sampleSelection: CollaborativeSessionBundle = {
  vendor: { business_name: "Oak & Stone Showroom", phone: null },
  session: { title: "Westwood kitchen", customer_name: "Jamie Morgan", share_token: "sample" },
  categories: [category],
  products,
  shortlistedProductIds: ["oak"],
  discussedProductIds: ["oak"],
  notesByProduct: { oak: ["Let’s see this next to the worktop sample."] },
};

export const sampleOverview = {
  ...sampleSelection.session,
  products,
  status: "active" as const,
  shortlisted_product_ids: sampleSelection.shortlistedProductIds,
  discussed_product_ids: sampleSelection.discussedProductIds,
  note_count: 1,
  open_count: 4,
  revisit_count: 2,
  created_at: "2026-10-12T12:00:00Z",
  last_opened_at: "2026-10-14T12:00:00Z",
};
