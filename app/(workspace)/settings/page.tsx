import { WorkspacePage } from "@/components/app/workspace-page";
import { VendorSettings } from "@/components/vendor/vendor-settings";

export default function SettingsPage() {
  return (
    <WorkspacePage
      eyebrow="Workspace"
      title="Settings"
      description="Manage your business details, contact information, and brand assets."
    >
      <VendorSettings />
    </WorkspacePage>
  );
}
