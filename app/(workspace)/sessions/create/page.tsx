import { WorkspacePage } from "@/components/app/workspace-page";
import { SessionCreateWorkspace } from "@/components/sessions/session-create-workspace";

export default function CreateSessionPage() {
  return (
    <WorkspacePage title="Create session">
      <SessionCreateWorkspace />
    </WorkspacePage>
  );
}
