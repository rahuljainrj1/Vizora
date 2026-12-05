import { z } from "zod";
import type { Estimate, ProductSnapshot } from "./calculation";

export const customerDecisions = ["selected", "undecided", "confirmed", "alternative", "excluded"] as const;
export const customerDecisionSchema = z.enum(customerDecisions);
export type CustomerDecision = z.infer<typeof customerDecisionSchema>;
export type SelectionStatus = CustomerDecision | "discussed";

export const statusLabels: Record<SelectionStatus, string> = {
  selected: "Selected", discussed: "Discussed", undecided: "Undecided",
  confirmed: "Confirmed", alternative: "Alternative", excluded: "Excluded",
};

export type SelectionState = {
  selected: boolean;
  status: SelectionStatus;
  fingerprint: string;
};

export type SelectionRow = SelectionState & {
  id: string;
  notes: string[];
  salesNote: string;
  noteVersion: number;
  question: string;
  included: boolean;
};

export type Resolution = SelectionState & { action: "keep" | "exclude" | "add" | "replace" | "remove"; lineId?: string };

export type ReviewItem = {
  productId: string;
  name: string;
  status: SelectionStatus;
  category: string | null;
  differences: string[];
  product: ProductSnapshot | null;
  question: string;
  canAdd: boolean;
  canExclude: boolean;
  lines: { id: string; name: string; sku: string; stale: boolean; reviewed: boolean }[];
  reviewed: boolean;
  excludedFromEstimate: boolean;
};

export type EstimateReview = {
  estimate: Estimate;
  selectionVersion: number;
  editable: boolean;
  items: ReviewItem[];
  history: { request_id: string; estimate_version: number; created_at: string; actions: string[] }[];
};

export function isUnresolved(status: SelectionStatus) {
  return status === "undecided" || status === "selected" || status === "discussed";
}
