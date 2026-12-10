import type { ReactNode } from "react";
import { WorkspacePageHeader } from "@/components/app/workspace-page-header";

export function WorkspacePage({ children, title, showHeader = false }: {
  children: ReactNode;
  title: string;
  showHeader?: boolean;
}) {
  return showHeader ? (
    <div className="vizora-page py-6">
      <WorkspacePageHeader title={title} className="mb-4 pb-3" />
      {children}
    </div>
  ) : (
    <div className="workspace-screen vizora-workspace-screen">
      <h1 className="sr-only">{title}</h1>
      {children}
    </div>
  );
}
