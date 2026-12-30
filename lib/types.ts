export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Vendor = {
  id: string;
  business_name: string;
  logo_path: string | null;
  logo_url: string | null;
  contact_name: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  address: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  business_category?: string | null;
  brand_color: string;
  created_at: string;
  updated_at: string;
};

export type Category = {
  id: string;
  vendor_id: string;
  name: string;
  slug: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type ProductImage = {
  id: string;
  vendor_id: string;
  product_id: string;
  storage_path: string;
  public_url: string;
  alt_text: string | null;
  asset_metadata?: { origin?: string };
  sort_order: number;
  is_primary: boolean;
  created_at: string;
};

export type ProductOption = {
  id: string;
  vendor_id: string;
  product_id: string;
  label: string;
  sku?: string | null;
  finish_color: string | null;
  image_id: string | null;
  linked_product_id: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type Product = {
  source_document_id?: string | null;
  status?: string;
  id: string;
  vendor_id: string;
  category_id: string | null;
  sku: string | null;
  name: string;
  material_type: string | null;
  finish_color: string | null;
  description: string | null;
  tags: string[];
  ai_metadata: Json;
  featured: boolean;
  display_order: number;
  created_at: string;
  updated_at: string;
};

export type ProductWithImages = Product & {
  brand?: string | null;
  manufacturer?: string | null;
  catalogue_attributes?: Json;
  category?: Category | null;
  images: ProductImage[];
  options: ProductOption[];
};

export type Catalog = {
  id: string;
  vendor_id: string;
  title: string;
  cover_title: string | null;
  contact_snapshot: Json;
  product_order: Json;
  options: Json;
  created_at: string;
  updated_at: string;
};

export type CatalogSession = {
  id: string;
  vendor_id: string;
  catalog_id: string;
  open_count: number;
  revisit_count: number;
  total_time_seconds: number;
  last_opened_at: string | null;
  created_at: string;
};

export type CustomerSession = {
  kitchenFeedback?: string[];
  kitchenReview?: import("./session/design-approval").DesignReview;
  railing_plan?: import("./railing-plan").Plan | null;
  follow_up_handled_through?: string | null;
  sale?: import("./sale").Sale | null;
  sale_version?: number;
  id: string;
  vendor_id: string;
  catalog_id: string | null;
  title: string;
  customer_name: string | null;
  customer_email: string | null;
  customer_phone: string | null;
  assigned_salesperson: string | null;
  share_token: string;
  public_access: "published" | "unpublished" | "revoked";
  open_count: number;
  last_opened_at: string | null;
  status: "active" | "archived";
  created_at: string;
  updated_at: string;
};

export type SessionProduct = {
  sales_note?:string|null;
  recommended?: boolean;
  vendor_id: string;
  session_id: string;
  product_id: string;
  sort_order: number;
  created_at: string;
};

export type SessionEventType =
  | "estimate_accepted"
  | "estimate_changes_requested"
  | "estimate_requested"
  | "session_opened"
  | "product_viewed"
  | "product_shortlisted"
  | "product_decision"
  | "compare_opened"
  | "comparison_changed"
  | "note_added"
  | "discussed"
  | "revisit";

export type SessionEvent = {
  selection_version?: number | null;
  vendor_id: string;
  id: string;
  session_id: string;
  event_type: SessionEventType;
  product_id: string | null;
  metadata: Json;
  created_at: string;
};

export type SessionActivityEvent = Pick<SessionEvent, "id" | "event_type" | "product_id" | "created_at"> & { note: string | null };

export type EstimateRequest = {
  id: string;
  createdAt: string;
  items: { id: string; name: string; sku: string | null; finish: string | null }[];
};

export type CustomerSessionSummary = CustomerSession & {
  designApproval?: { version: string; at: string };
  recommendedProductIds?: string[];
  nextAction?: import("./sales-action").SalesAction | null;
  estimateRequest?: EstimateRequest;
  products: ProductWithImages[];
  shortlisted_product_ids: string[];
  discussed_product_ids: string[];
  revisit_count: number;
  note_count: number;
};

export type BootstrapData = {
  vendor: Vendor;
  categories: Category[];
  products: ProductWithImages[];
  catalogs: Catalog[];
  sessions: CatalogSession[];
};

export type SharedProduct = Pick<Product, "id" | "sku" | "name" | "category_id" | "description" | "material_type" | "finish_color" | "tags"> & {
  images: Pick<ProductImage, "public_url" | "alt_text" | "is_primary">[];
};

type SharedCatalogProducts = {
  categories: Pick<Category, "id" | "name">[];
  products: SharedProduct[];
};

export type SessionBundle = SharedCatalogProducts & {
  session: Pick<CatalogSession, "id">;
  catalog: Pick<Catalog, "title" | "cover_title" | "options">;
  vendor: Pick<Vendor, "business_name" | "logo_url" | "phone" | "email" | "address">;
};

export type CollaborativeSessionBundle = SharedCatalogProducts & {
  kitchenAssets?:Promise<Awaited<ReturnType<typeof import("./session/public-kitchen").publicKitchen>>|null>;
  design?: import("./session/design-approval").DesignReview;
  designApproval?: { version: string; at: string };
  measuredQuantities?: Record<string,string>;
  recommendedProductIds?: string[];
  session: Pick<CustomerSession, "title" | "customer_name" | "share_token">;
  vendor: Pick<Vendor, "business_name" | "phone">;
  selectionVersion: number;
  canRequestEstimate?: boolean;
  requestedProductIds?: string[];
  shortlistedProductIds: string[];
  discussedProductIds: string[];
  decisionsByProduct?: Record<string, import("./estimates/selection").CustomerDecision>;
  notesByProduct: Record<string, string[]>;
  comparisonProductIds: string[];
  viewerCount?: number;
};
