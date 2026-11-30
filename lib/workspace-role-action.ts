"use server";

import { cookies } from "next/headers";
import { getAppUrl } from "@/lib/supabase/server";
import { requireVendor } from "@/lib/supabase/auth";
import {
  normalizeWorkspaceRole,
  workspaceRoleCookie,
  type WorkspaceRole,
} from "@/lib/workspace-role";

const roleCookieMaxAge = 365 * 24 * 60 * 60;

export async function saveWorkspaceRole(value: WorkspaceRole): Promise<WorkspaceRole> {
  const role = normalizeWorkspaceRole(value);
  await requireVendor();

  const cookieStore = await cookies();
  cookieStore.set(workspaceRoleCookie, role, {
    httpOnly: true,
    secure: getAppUrl().startsWith("https:"),
    sameSite: "lax",
    path: "/",
    maxAge: roleCookieMaxAge,
  });

  return role;
}
