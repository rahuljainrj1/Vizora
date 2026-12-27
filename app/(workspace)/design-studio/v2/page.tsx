import { requireVendorPage } from "@/lib/supabase/auth";
import { Studio } from "@/components/design-studio/v2/studio";

export const metadata = { title: "Design Studio 2.0" };

export default async function StudioPage() {
  const { vendor } = await requireVendorPage();
  return <Studio workspace={vendor.id} />;
}
