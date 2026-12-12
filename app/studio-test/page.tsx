import { notFound } from "next/navigation";
import { DesignEditor } from "@/components/design-studio/design-editor";

export default async function StudioTestPage({ searchParams }: { searchParams: Promise<{ sample?: string }> }) {
  if (process.env.NODE_ENV !== "development" || process.env.VIZORA_STUDIO_TEST !== "1") notFound();
  const { sample } = await searchParams;
  return (
    <div className="pt-16">
      <DesignEditor workspaceId="visual-fixture" id={sample === "oak-corner" ? sample : "oak-island"} />
    </div>
  );
}
