import { WorkspacePage } from "@/components/app/workspace-page";
import { SessionCreateWorkspace } from "@/components/sessions/session-create-workspace";

export default async function CreateSessionPage({ searchParams }: {
  searchParams: Promise<{ catalog?: string | string[] }>;
}) {
  const { catalog } = await searchParams;
  const catalogId = typeof catalog === "string" ? catalog : undefined;
  return (
    <WorkspacePage title="Create session">
      <SessionCreateWorkspace key={catalogId} initialCatalogId={catalogId} />
    </WorkspacePage>
  );
}
