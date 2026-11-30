import { notFound } from "next/navigation";
import { DesignEditor } from "@/components/design-studio/design-editor";

export default function StudioTestPage() {
  if (process.env.NODE_ENV !== "development" || process.env.VIZORA_STUDIO_TEST !== "1") notFound();
  return (
    <div className="pt-16">
      <DesignEditor workspaceId="visual-fixture" id="oak-island" />
    </div>
  );
}
