import type { ComponentProps, ReactNode } from "react";
import { WorkspacePageHeader } from "@/components/app/workspace-page-header";

export function WorkspacePage({ children, ...header }: ComponentProps<typeof WorkspacePageHeader> & { children: ReactNode }) {
  return (
    <>
      <WorkspacePageHeader {...header} />
      {children}
    </>
  );
}
