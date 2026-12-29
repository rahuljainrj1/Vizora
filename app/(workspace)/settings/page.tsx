import { WorkspacePage } from "@/components/app/workspace-page";
import { VendorSettings } from "@/components/vendor/vendor-settings";

import { requireVendorPage } from "@/lib/supabase/auth";

export default async function SettingsPage() {
  const { vendor } = await requireVendorPage();
  return (
    <WorkspacePage title="Settings">
      <VendorSettings key={vendor.id} initialVendor={vendor} />
    </WorkspacePage>
  );
}
