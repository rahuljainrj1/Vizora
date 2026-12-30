import type { z } from "zod";
import type { fieldsSchema } from "./model.mjs";

export type Fields = z.output<typeof fieldsSchema>;
export type ReviewCandidate = {
  id: string;
  document_id: string;
  source_page: number;
  fields: Fields;
  original: {
    fields: Fields;
    box?: number[];
    classification?: string;
    warnings?: string[];
    related?: { page: number; sku: string }[];
    fieldEvidence?: Partial<Record<keyof Fields, { page?: number; text: string; score: number; source: string }>>;
    states?: Partial<Record<keyof Fields, string>>;
    evidence: string;
    confidence: string;
    method: string;
    scores?: Record<"identification" | "category" | "name" | "sku" | "image" | "attributes", number>;
    failedFields?: (keyof Fields)[];
    fieldScores?: Partial<Record<keyof Fields, number>>;
    thresholds?: { medium: number; high: number };
    categoryHint?: string | null;
    imageOptions?: { page: number; imageUrl?: string | null }[];
    sources?: { page: number; box?: number[]; ordinal: number; method: string; evidence: string; image?: string | null; imageUrl?: string | null }[];
  };
  status: "draft" | "pending_review" | "active" | "rejected";
  decision: string | null;
  updated_at: string;
  ready: boolean;
  pageCount: number | null;
  thumbnailUrl?: string | null;
  imageUrl: string | null;
  additionalImageUrls?: string[];
  asset_metadata: { evidence?: string; score?: number; origin?: string; associationConfidence?: "low" | "medium" | "high" };
  previewUrl: string | null;
  originalUrl: string | null;
  documentName: string;
  duplicates: { name: string | null; sku: string | null; reason: string; product_id: string | null }[];
};
export type CatalogueAsset = {
  id: string;
  asset_type: "photograph" | "material_sample" | "seamless_texture" | "technical";
  asset_metadata: {
    width?: number; height?: number; format?: string; textureStatus?: string;
    studioMaterial?: unknown; sampleCrop?: unknown;
    sourceDocumentId?: string; sourcePage?: number; origin?: string; surfaces?: string[];
  };
  is_primary: boolean;
  url: string | null;
};
export type RelatedPart = { id: string; name: string; sku: string | null };
export type CatalogueProduct = {
  parentProduct?: RelatedPart;
  spareParts?: RelatedPart[];
  id: string; name: string; sku: string | null; brand: string | null; manufacturer: string | null;
  collection: string | null; description: string | null; material_type: string | null;
  finish_color: string | null; status: "active" | "archived"; updated_at: string;
  category_id: string | null; category: string | null; compatibleSurfaces: string[];
  catalogue_attributes: Partial<Fields>;
  variants: { id: string; label: string; finish_color: string | null; sku?: string | null; image_id: string | null }[];
  assets: CatalogueAsset[];
};
export type ProductPage = {
  products: CatalogueProduct[];
  count: number;
  categories: { id: string; name: string }[];
};
export type CatalogueJob = {
  id: string;
  document_id: string;
  status: "queued" | "processing" | "review_required" | "completed" | "failed";
  progress: number;
  error_message: string | null;
  extraction_report?: {
    engine?: string; ready?: number;
    pagesProcessed: number; pagesAnalysed: number; reviewPages: number[]; failedPages: number[];
    products: number; variants: number; uncertain: number; missingSkus: number; missingImages: number;
    missingAttributes: number; decorative: number; duplicates: number; rejectedFields: number;
  } | null;
  extraction_issues?: { page: number; ordinal?: number; step: string; reason?: string }[];
  catalog_documents: {
    name: string; file_size: number; page_count: number | null;
    created_at: string; hints: { catalogueName: string | null };
    catalogue_candidates?: { count: number }[];
  };
};

export type SkuBreakdown = { label: string; count: number };

export type ProductOverviewStats = {
  daily: { date: string; count: number }[];
  categories: SkuBreakdown[];
  finishes: SkuBreakdown[];
  materials: SkuBreakdown[];
  catalogueCount: number;
  averageProductsPerCatalogue: number | null;
};
