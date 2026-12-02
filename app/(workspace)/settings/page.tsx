import { WorkspacePage } from "@/components/app/workspace-page";
import { VendorSettings } from "@/components/vendor/vendor-settings";

export default function SettingsPage() {
  return (
    <WorkspacePage title="Settings">
      <VendorSettings />
    </WorkspacePage>
  );
}
