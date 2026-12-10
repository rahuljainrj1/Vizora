"use client";

import {
  createContext,
  useContext,
  useMemo,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { saveWorkspaceRole } from "@/lib/workspace-role-action";
import {
  isOwnerOnlyWorkspacePath,
  type WorkspaceRole,
} from "@/lib/workspace-role";

type WorkspaceRoleContextValue = {
  role: WorkspaceRole;
  isOwner: boolean;
  isSales: boolean;
  isRolePending: boolean;
  salesMember: boolean;
  setRole: (role: WorkspaceRole) => void;
};

const WorkspaceRoleContext = createContext<WorkspaceRoleContextValue | null>(null);

export function WorkspaceRoleProvider({
  initialRole,
  salesMember = false,
  children,
}: {
  initialRole: WorkspaceRole;
  salesMember?: boolean;
  children: ReactNode;
}) {
  const [role, setRoleState] = useState(initialRole);
  const [isRolePending, startTransition] = useTransition();
  const pathname = usePathname();
  const router = useRouter();

  const value = useMemo<WorkspaceRoleContextValue>(() => ({
    role,
    isOwner: role === "owner",
    isSales: role === "sales",
    isRolePending,
    salesMember,
    setRole(nextRole) {
      if (salesMember || nextRole === role || isRolePending) return;

      const previousRole = role;
      setRoleState(nextRole);

      startTransition(async () => {
        try {
          const savedRole = await saveWorkspaceRole(nextRole);
          setRoleState(savedRole);

          if (
            savedRole === "sales" &&
            isOwnerOnlyWorkspacePath(pathname ?? "")
          ) {
            router.replace("/catalog");
          }
        } catch {
          setRoleState(previousRole);
        }
      });
    },
  }), [isRolePending, pathname, role, router, salesMember]);

  return (
    <WorkspaceRoleContext.Provider value={value}>
      {children}
    </WorkspaceRoleContext.Provider>
  );
}

export function useWorkspaceRole() {
  const context = useContext(WorkspaceRoleContext);
  if (!context) {
    throw new Error("useWorkspaceRole must be used within WorkspaceRoleProvider");
  }
  return context;
}
