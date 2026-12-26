import { redirect } from "next/navigation";
import { OnboardingFlow } from "@/components/onboarding/onboarding-flow";
import { listInvitations } from "@/lib/onboarding/invitations";
import { getOnboarding, getSetupFacts, resolveSetupStep } from "@/lib/onboarding/server";
import { requireVendorPage } from "@/lib/supabase/auth";
import { getVendorLogo } from "@/lib/supabase/data";

export default async function OnboardingPage({ searchParams }: {
  searchParams: Promise<{ step?: string }>;
}) {
  const context = await requireVendorPage();
  const [state, params] = await Promise.all([getOnboarding(context), searchParams]);
  if (!state || state.status === "completed") redirect("/dashboard");
  const step = resolveSetupStep(state, params.step);
  const { client, vendor, accountEmail } = context;
  const [facts, invitations, logo, categories] = await Promise.all([
    step === "profile" ? { activeProducts: 0, invitationsSent: 0 } : getSetupFacts(context),
    step === "team" ? listInvitations(context) : [],
    step === "profile" ? getVendorLogo(client, vendor.id, vendor.logo_path) : null,
    step === "catalogue" ? client.from("categories").select("id,name")
      .eq("vendor_id", vendor.id).is("parent_id", null).order("sort_order").order("name") : null,
  ]);
  return <OnboardingFlow key={step} state={state} step={step} facts={facts} invitations={invitations} categories={categories?.data ?? []}
    vendor={{ ...vendor, email: vendor.email ?? accountEmail ?? null, logo_url: logo }} />;
}
