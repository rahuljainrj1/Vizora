export const workspaceRoleCookie = "vizora-workspace-role";

export type WorkspaceRole = "owner" | "sales";

export function normalizeWorkspaceRole(value: unknown): WorkspaceRole {
  return value === "sales" ? "sales" : "owner";
}

export function isOwnerOnlyWorkspacePath(pathname: string) {
  return (
    pathname === "/settings" ||
    pathname.startsWith("/settings/") ||
    pathname === "/administration" ||
    pathname.startsWith("/administration/") ||
    pathname === "/team" ||
    pathname.startsWith("/team/") ||
    pathname === "/catalog/create-catalog" ||
    pathname.startsWith("/catalog/create-catalog/")
  );
}

export function isSalesWorkspacePath(pathname: string) {
  return pathname === "/dashboard" || pathname === "/sessions" || pathname.startsWith("/sessions/");
}
