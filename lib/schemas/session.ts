import { kitchenPlanSchema } from "../kitchen-plan";
import { planSchema } from "@/lib/railing-plan";
import { z } from "zod";
import { customerDecisionSchema } from "@/lib/estimates/selection";

export const sessionCreateSchema = z.object({
  kitchenPlan:kitchenPlanSchema.optional(),
  kitchenPreviews:z.array(z.string().max(50000).regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/).nullable()).max(5).optional(),
  railingPlan: planSchema.optional(),
  publish: z.boolean().optional(),
  title: z.string().trim().min(2, "Session title is required"),
  customerName: z.string().trim().optional().default(""),
  customerEmail: z.union([z.literal(""), z.email()]).optional().default(""),
  customerPhone: z.string().trim().max(40).optional().default(""),
  assignedSalesperson: z.string().trim().max(120).optional().default(""),
  catalogId: z.string().uuid().optional().nullable(),
  productIds: z
    .array(z.string().uuid())
    .min(1, "Choose at least one product for the session"),
}).refine(input=>!input.kitchenPlan||(!input.railingPlan&&input.kitchenPlan.parts.length===input.productIds.length&&
  input.kitchenPlan.parts.every(p=>input.productIds.includes(p.id))),{path:["kitchenPlan"],message:"Review the kitchen products."})
.refine(input => !input.railingPlan || (input.railingPlan.parts.length === input.productIds.length &&
  input.railingPlan.parts.every(part => input.productIds.includes(part.id))), {
  path: ["railingPlan"], message: "Check selected railing components.",
});

export const sessionStatusSchema = z.object({
  status: z.enum(["active", "archived"]),
  expectedUpdatedAt: z.iso.datetime({ offset: true }).optional(),
});

export const selectionEventTypes = ["product_shortlisted", "product_decision", "discussed", "note_added", "comparison_changed"] as const;

export const sessionAccessSchema = z.object({
  action: z.enum(["publish", "unpublish", "revoke"]),
  expectedAccess: z.enum(["published", "unpublished", "revoked"]),
  expectedToken: z.string().min(1),
});

export const sessionEventReceiptSchema = z.object({
  data: z.object({ requestId: z.uuid(), selectionVersion: z.number().int().nonnegative() }),
});

export const publicSelectionSchema = z.object({
  designApproval: z.object({ version: z.string(), at: z.string() }).optional(),
  recommendedProductIds: z.array(z.uuid()).optional(),
  selectionVersion: z.number().int().nonnegative(),
  canRequestEstimate: z.boolean().optional(),
  requestedProductIds: z.array(z.uuid()).optional(),
  shortlistedProductIds: z.array(z.string()),
  discussedProductIds: z.array(z.string()),
  decisionsByProduct: z.record(z.string(), customerDecisionSchema),
  notesByProduct: z.record(z.string(), z.array(z.string())),
  comparisonProductIds: z.array(z.string()),
});

export const requestedIds = z.array(z.uuid()).min(1).max(300)
  .refine(ids => new Set(ids).size === ids.length);

export const requestedItems = z.array(z.object({
  id: z.uuid(), name: z.string(), sku: z.string().nullable(), finish: z.string().nullable(),
})).min(1).max(300);

export const sessionEventSchema = z.object({
  requestId: z.uuid(),
  expectedVersion: z.number().int().nonnegative().optional(),
  eventType: z.enum([
    "design_approved",
    "estimate_requested",
    "session_opened",
    "product_viewed",
    "product_shortlisted",
    "product_decision",
    "compare_opened",
    "note_added",
    "discussed",
    "comparison_changed",
  ]),
  productId: z.string().uuid().optional().nullable(),
  visitorKey: z.string().trim().max(128).optional(),
  metadata: z.record(z.string(), z.unknown()).optional().default({}),
});

export type SessionCreateInput = z.infer<typeof sessionCreateSchema>;
export type SessionStatusInput = z.infer<typeof sessionStatusSchema>;
export type SessionEventInput = z.infer<typeof sessionEventSchema>;
