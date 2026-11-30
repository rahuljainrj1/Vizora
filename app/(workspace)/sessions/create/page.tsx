import { WorkspacePage } from "@/components/app/workspace-page";
import { SessionCreateWorkspace } from "@/components/sessions/session-create-workspace";

export default function CreateSessionPage() {
  return (
    <WorkspacePage
      eyebrow="Sessions"
      title="Create session"
      description="Build a mobile-first follow-up link with QR and WhatsApp sharing."
      backHref="/sessions"
      backLabel="Back to sessions"
    >
      <SessionCreateWorkspace />
    </WorkspacePage>
  );
}
