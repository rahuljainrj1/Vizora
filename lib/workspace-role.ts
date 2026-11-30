export const workspaceRoleCookie = "vizora-workspace-role";

export type WorkspaceRole = "owner" | "sales";

export function normalizeWorkspaceRole(value: unknown): WorkspaceRole {
  return value === "sales" ? "sales" : "owner";
}

export function isOwnerOnlyWorkspacePath(pathname: string) {
  return (
    pathname === "/settings" ||
    pathname.startsWith("/settings/") ||
    pathname === "/catalog/create-catalog" ||
    pathname.startsWith("/catalog/create-catalog/")
  );
}
