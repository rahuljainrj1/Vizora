import { suggestedSpace } from "@/lib/showroom";
import { requireVendorPage } from "@/lib/supabase/auth";
import { Studio } from "@/components/design-studio/v2/studio";

export const metadata = { title: "Design Studio 2.0" };

export default async function StudioPage() {
  const { vendor, onboarding } = await requireVendorPage();
  return <Studio startingSpace={onboarding?.startingSpace ?? suggestedSpace(vendor.business_category)} workspace={vendor.id} />;
}
