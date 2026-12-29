import { suggestedSpace } from "@/lib/showroom";
import { spaces } from "@/lib/kitchen-rendering/space";
import { z } from "zod";
import { setupSteps, setupTransition, type Onboarding, type SetupFacts } from "./model";
import { vendorProfileColumns, vendorSchema } from "@/lib/schemas/vendor";
import { VendorAccessError, type VendorContext } from "@/lib/supabase/auth";

const profileSchema = vendorSchema.omit({ brandColor: true, contactName: true }).extend({
  startingSpace: z.enum(spaces).optional(),
  website: z.url({ protocol: /^https?$/ }).max(300).or(z.literal("")).optional(),
});

export const setupAction = z.discriminatedUnion("action", [
  z.object({ action: z.literal("profile"), profile: profileSchema }),
  z.object({ action: z.enum(["start", "complete", "skip"]), step: z.enum(["catalogue", "team", "demo"]) }),
  z.object({ action: z.literal("finish") }),
]);

type SetupAction = z.infer<typeof setupAction>;

export async function getOnboarding({ client, vendor, onboarding }: VendorContext): Promise<Onboarding | null> {
  if (onboarding !== undefined) return onboarding;
  const { data, error } = await client.from("vendors").select("onboarding").eq("id", vendor.id).single();
  if (error) throw new Error(error.message);
  return data.onboarding;
}

export async function getSetupFacts({ client, vendor }: VendorContext): Promise<SetupFacts> {
  const [products, invitations] = await Promise.all([
    client.from("products").select("id", { head: true, count: "exact" })
      .eq("vendor_id", vendor.id).eq("status", "active"),
    client.from("workspace_invitations").select("id", { head: true, count: "exact" })
      .eq("vendor_id", vendor.id).in("status", ["sent", "accepted"]),
  ]);
  if (products.error || invitations.error) throw new Error("Couldn’t check your workspace setup. Try again.");
  return { activeProducts: products.count ?? 0, invitationsSent: invitations.count ?? 0 };
}

export async function saveSetup(context: VendorContext, input: SetupAction): Promise<Onboarding> {
  const { client, vendor } = context;
  const state = await getOnboarding(context);
  if (!state) throw new VendorAccessError("This workspace already has access to the dashboard.", 409);
  if (state.status === "completed") return state;
  const now = new Date().toISOString();
  let updated: Onboarding;
  let profile;
  if (input.action === "profile") {
    profile = vendorProfileColumns({ ...input.profile, brandColor: vendor.brand_color, contactName: vendor.contact_name ?? undefined });
    const startingSpace = input.profile.startingSpace ?? state.startingSpace ?? suggestedSpace(input.profile.businessCategory);
    if (state.startingSpace === startingSpace && state.steps.profile.status === "completed" &&
      Object.entries(profile).every(([key, value]) => vendor[key as keyof typeof vendor] === value)) {
      return state;
    }
    updated = setupTransition({ ...state, startingSpace }, "profile", "completed", now);
  } else {
    if (state.steps.profile.status !== "completed") {
      throw new VendorAccessError("Save your showroom profile to continue.", 422);
    }
    if (input.action === "finish") {
      if (!vendor.business_name.trim()) throw new VendorAccessError("A showroom name is required.", 422);
      updated = setupTransition(state, "finish", "completed", now);
    } else {
      const { step, action } = input;
      if (action === "start" && state.steps[step].status === "completed") return state;
      if (action === "complete") {
        if (step === "demo" && !["in_progress", "completed"].includes(state.steps.demo.status)) {
          throw new VendorAccessError("Open the sample selection before finishing the demonstration.", 422);
        }
        if (step !== "demo") {
          const facts = await getSetupFacts(context);
          if (step === "catalogue" && !facts.activeProducts) {
            throw new VendorAccessError("Add a product or publish a reviewed import to continue.", 422);
          }
          if (step === "team" && !facts.invitationsSent) {
            throw new VendorAccessError("Send an invitation successfully before marking team setup complete.", 422);
          }
        }
      }
      const status = action === "start" ? "in_progress" : action === "skip" ? "skipped" : "completed";
      if (state.steps[step].status === status) return state;
      updated = setupTransition(state, step, status, now);
    }
  }

  const { data, error } = await client.from("vendors").update({ ...profile, onboarding: updated })
    .eq("id", vendor.id).eq("onboarding->>revision", String(state.revision)).select("id").maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new VendorAccessError("Setup changed in another tab. Refresh to get the latest progress.", 409);
  return updated;
}

export function resolveSetupStep(state: Onboarding, requested: unknown) {
  if (state.steps.profile.status !== "completed") return "profile";
  return setupSteps.find((step) => step === requested) ?? state.current;
}
