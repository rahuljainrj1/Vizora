"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Boxes,
  BookOpen,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  Moon,
  Sun,
  PencilRuler,
  Settings,
  UserRound,
  UsersRound,
} from "lucide-react";
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupLabel, SidebarHeader,
  SidebarInset, SidebarMenu, SidebarMenuBadge, SidebarMenuButton,
  SidebarMenuItem, SidebarProvider, SidebarTrigger, useSidebar,
} from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useBootstrapQuery, useSessionsQuery } from "@/lib/queries";
import { useWorkspaceRole } from "@/components/app/workspace-role-context";

const dashboardNavItem = { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard } as const;
const projectsNavItem = { href: "/design-studio#saved-designs", label: "Projects", icon: FolderOpen } as const;
const productsNavItem = {
  href: "/products",
  label: "Catalogue",
  icon: Boxes,
  countKey: "products",
} as const;
const catalogNavItem = {
  href: "/catalog",
  label: "Shared Catalogues",
  icon: BookOpen,
  countKey: "catalogs",
} as const;
const sessionsNavItem = {
  href: "/sessions",
  label: "Customer Sessions",
  icon: UsersRound,
  countKey: "sessions",
} as const;
const designStudioNavItem = {
  href: "/design-studio",
  label: "Design Studio",
  icon: PencilRuler,
} as const;
const navItems = [
  dashboardNavItem,
  productsNavItem,
  sessionsNavItem,
  projectsNavItem,
  designStudioNavItem,
  catalogNavItem,
];

type NavigationCounts = {
  products?: number;
  catalogs?: number;
  sessions?: number;
};

export function WorkspaceFrame({ businessName, initialDark = false, initialSidebarOpen = true, children }: {
  businessName: string; initialDark?: boolean; initialSidebarOpen?: boolean; children: ReactNode;
}) {
  const [dark, setDark] = useState(initialDark);

  return (
    <SidebarProvider defaultOpen={initialSidebarOpen} data-workspace-theme={dark ? "dark" : "light"}
      style={{ "--sidebar-width": "14rem", "--sidebar-width-icon": "3.5rem", "--header-height": "4rem" } as CSSProperties}>
      <AppSidebar />
      <SidebarInset className="min-w-0 bg-surface-soft">
        <header className="sticky top-0 z-30 flex h-(--header-height) shrink-0 items-center gap-3 border-b border-hairline bg-surface-soft px-4 sm:px-6">
          <WorkspaceSidebarTrigger />
          <Separator orientation="vertical" className="mx-1 data-[orientation=vertical]:h-4" />
          <div className="min-w-0">
            <span className="block truncate text-sm font-semibold text-ink">{businessName}</span>
            <span className="block text-xs text-muted">Showroom</span>
          </div>
          <AccountMenu businessName={businessName} dark={dark} toggleTheme={() => {
            const next = !dark;
            setDark(next);
            document.cookie = `vizora-workspace-theme=${next ? "dark" : "light"}; Path=/; Max-Age=31536000; SameSite=Lax`;
          }} />
        </header>
        <div id="workspace-main" tabIndex={-1} className="mx-auto w-full min-w-0 max-w-[1440px] px-4 py-5 focus:outline-none sm:px-6 sm:py-6 xl:px-8">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}

function WorkspaceSidebarTrigger() {
  const { isMobile, open, openMobile } = useSidebar();
  return <SidebarTrigger className="size-11 shrink-0" aria-label="Toggle workspace sidebar"
    aria-controls="workspace-sidebar" aria-expanded={isMobile ? openMobile : open} />;
}

function AccountMenu({ businessName, dark, toggleTheme }: { businessName: string; dark: boolean; toggleTheme: () => void }) {
  const { role, setRole, isRolePending } = useWorkspaceRole();
  const initials = businessName.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase();
  const item = "flex min-h-11 w-full items-center gap-3 rounded-control px-3 text-left text-sm text-ink hover:bg-surface-card focus-visible:outline-2 focus-visible:outline-accent disabled:text-muted";
  return <Popover>
    <PopoverTrigger asChild>
      <button type="button" aria-label="Account menu" className="ml-auto grid size-10 shrink-0 place-items-center rounded-full bg-accent-soft text-sm font-semibold text-accent focus-visible:outline-2 focus-visible:outline-accent">
        {initials || <UserRound size={18} />}
      </button>
    </PopoverTrigger>
    <PopoverContent align="end" aria-label="Account options" className="p-2">
      <div className="mb-1 border-b border-hairline px-3 py-2">
        <p className="truncate text-sm font-semibold">{businessName}</p>
        <p className="text-xs text-muted">{role === "owner" ? "Owner" : "Sales"}</p>
      </div>
      <button type="button" className={item} disabled={isRolePending} onClick={() => setRole(role === "owner" ? "sales" : "owner")}>
        <UserRound size={16} aria-hidden="true" />Switch to {role === "owner" ? "Sales" : "Owner"}
      </button>
      {role === "owner" ? <Link href="/settings" className={item}><Settings size={16} aria-hidden="true" />Account settings</Link>
        : <p className="flex min-h-11 items-center gap-3 px-3 text-sm text-muted"><Settings size={16} aria-hidden="true" />Account settings · Owner only</p>}
      <button type="button" className={item} onClick={toggleTheme}>
        {dark ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
        Theme · {dark ? "Switch to light" : "Switch to dark"}
      </button>
      <form method="post" action="/auth/session" className="mt-1 border-t border-hairline pt-1">
        <input type="hidden" name="intent" value="logout" />
        <button type="submit" className={item}><LogOut size={16} aria-hidden="true" />Sign out</button>
      </form>
    </PopoverContent>
  </Popover>;
}

function AppSidebar() {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();
  const { data: bootstrap } = useBootstrapQuery();
  const { data: sessionData } = useSessionsQuery();
  const counts: NavigationCounts = {
    products: bootstrap?.products.length,
    catalogs: bootstrap?.catalogs.length,
    sessions: sessionData?.sessions.length,
  };

  return (
    <Sidebar variant="inset" collapsible="icon" aria-label="Workspace sidebar">
      <SidebarHeader className="border-b border-sidebar-border">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild size="lg" tooltip="Vizora">
              <Link href="/products" aria-label="Vizora workspace home" onClick={() => setOpenMobile(false)}>
                <Image src="/brand/vizora-app-icon.svg" alt="" width={32} height={32} className="shrink-0 rounded-control" />
                <span className="text-base font-semibold group-data-[collapsible=icon]:sr-only">Vizora</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent id="workspace-sidebar">
        <SidebarGroup>
          <SidebarGroupLabel>Workspace</SidebarGroupLabel>
          <SidebarMenu>
            {navItems.map(item => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              const count = "countKey" in item ? counts[item.countKey as keyof NavigationCounts] : undefined;
              return (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton asChild isActive={active} tooltip={item.label}>
                    <Link href={item.href} aria-label={item.label} aria-current={active ? "page" : undefined}
                      onClick={() => setOpenMobile(false)}>
                      <item.icon aria-hidden="true" />
                      <span className="group-data-[collapsible=icon]:sr-only">{item.label}</span>
                    </Link>
                  </SidebarMenuButton>
                  {count === undefined ? null : <SidebarMenuBadge aria-hidden="true">{count}</SidebarMenuBadge>}
                </SidebarMenuItem>
              );
            })}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
