import type { ReactNode } from "react";
import { WorkspacePageHeader } from "@/components/app/workspace-page-header";

export function WorkspacePage({ children, title, showHeader = false }: {
  children: ReactNode;
  title: string;
  showHeader?: boolean;
}) {
  return showHeader ? (
    <div className="p-4 sm:p-6">
      <WorkspacePageHeader title={title} className="mb-4 pb-3" />
      {children}
    </div>
  ) : (
    <>
      <h1 className="sr-only">{title}</h1>
      {children}
    </>
  );
}
