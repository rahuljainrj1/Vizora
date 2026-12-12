"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeftRight,
  Bell,
  Boxes,
  BookOpen,
  ChartNoAxesCombined,
  ChevronDown,
  ChevronsLeft,
  FileText,
  FolderOpen,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Moon,
  Plus,
  Sun,
  PencilRuler,
  Settings,
  UserRoundCog,
  UserRound,
  UsersRound,
} from "lucide-react";
import { DashboardTopbarActions } from "@/components/app/dashboard-topbar-actions";
import { Button } from "@/components/ui/button";
import {
  Sidebar, SidebarProvider, SidebarTrigger, useSidebar,
} from "@/components/ui/sidebar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { isOwnerOnlyWorkspacePath, isSalesWorkspacePath } from "@/lib/workspace-role";
import { WORKSPACE_DRAWER_QUERY } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import styles from "./workspace-frame.module.css";
import { useNavigationQuery } from "@/lib/queries";
import { useWorkspaceOnline } from "./query-provider";
import { SessionSyncStatus } from "./session-sync";
import { useWorkspaceRole } from "@/components/app/workspace-role-context";

const dashboardNavItem = { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard } as const;
const projectsNavItem = { href: "/projects", label: "Projects", icon: FolderOpen } as const;
const productsNavItem = {
  href: "/products",
  label: "Products",
  icon: Boxes,
  countKey: "products",
} as const;
const catalogueNavItem = {
  href: "/catalogue",
  label: "Catalogue",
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
const estimatesNavItem = { href: "/estimates", label: "Estimates", icon: FileText } as const;
const analyticsNavItem = { href: "/analytics", label: "Analytics", icon: ChartNoAxesCombined } as const;
const teamNavItem = { href: "/team", label: "Team", icon: UserRoundCog } as const;
const settingsNavItem = { href: "/settings", label: "Settings", icon: Settings } as const;
const navSections = [
  { label: "Workspace", items: [dashboardNavItem, sessionsNavItem, productsNavItem, estimatesNavItem, projectsNavItem, designStudioNavItem, catalogueNavItem] },
  { label: "Insights", items: [analyticsNavItem] },
  { label: "Administration", items: [teamNavItem, settingsNavItem] },
];

type NavigationCounts = {
  products?: number;
  catalogs?: number;
  sessions?: number;
};

const focusClass = "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent";

function getInitials(name: string) {
  return (name.match(/[\p{L}\p{N}]+/gu) ?? []).slice(0, 2).map(word => word[0]).join("").toUpperCase();
}

export function WorkspaceFrame({ businessName, userName, userImage, initialDark = false, children }: {
  businessName: string;
  /** Signed-in person. Falls back to a generic user icon when absent. */
  userName?: string | null;
  userImage?: string | null;
  initialDark?: boolean;
  children: ReactNode;
}) {
  const [dark, setDark] = useState(initialDark);
  const [expanded, setExpanded] = useState(true);

  function toggleTheme() {
    const next = !dark;
    setDark(next);
    document.cookie = `vizora-workspace-theme=${next ? "dark" : "light"}; Path=/; Max-Age=31536000; SameSite=Lax`;
  }

  return (
    <SidebarProvider
      open={expanded}
      onOpenChange={setExpanded}
      mobileQuery={WORKSPACE_DRAWER_QUERY}
      persistOpen={false}
      data-workspace-theme={dark ? "dark" : "light"}
      data-sidebar-expanded={expanded}
      className="vizora-workspace-frame"
      style={{ "--sidebar-width": "var(--workspace-current-width)" } as CSSProperties}
    >
      <WorkspaceShell
        businessName={businessName}
        userName={userName}
        userImage={userImage}
        dark={dark}
        toggleTheme={toggleTheme}
      >
        {children}
      </WorkspaceShell>
    </SidebarProvider>
  );
}

function WorkspaceShell({ businessName, userName, userImage, dark, toggleTheme, children }: {
  businessName: string;
  userName?: string | null;
  userImage?: string | null;
  dark: boolean;
  toggleTheme: () => void;
  children: ReactNode;
}) {
  const { isMobile, open, setOpen, openMobile, setOpenMobile } = useSidebar();
  const pathname = usePathname();
  const { data: navigation } = useNavigationQuery();
  const online = useWorkspaceOnline();
  const showroomName = navigation?.vendor.business_name?.trim() || businessName;
  const counts: NavigationCounts = navigation ?? {};
  const trigger = useRef<HTMLButtonElement>(null);
  const collapse = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isMobile) setOpenMobile(false);
  }, [isMobile, setOpenMobile]);

  return (
    <>
      <Sidebar variant="sidebar" collapsible="offcanvas" responsiveIcon className="border-hairline motion-reduce:transition-none">
        <div id="workspace-sidebar" className="flex h-full min-h-0 flex-col bg-surface-card">
          <WorkspaceNavigation counts={counts} rail={!open}
            collapseControl={open && <Button ref={collapse} type="button" variant="ghost" size="icon"
              className={cn(styles.sidebarTrigger, "shrink-0 border-transparent bg-transparent", focusClass)}
              aria-label="Collapse workspace sidebar" aria-controls="workspace-sidebar" aria-expanded={true}
              onClick={() => {
                setOpen(false);
                requestAnimationFrame(() => trigger.current?.focus());
              }}>
              <ChevronsLeft size={18} aria-hidden="true" />
            </Button>}
            account={{ businessName: showroomName, userName, userImage, dark, toggleTheme }} />
        </div>
      </Sidebar>
      <Sheet open={isMobile && openMobile} onOpenChange={setOpenMobile}>
        <SheetContent
          id="workspace-mobile-sidebar"
          side="left"
          className="vizora-workspace-drawer flex w-(--vizora-drawer-size) flex-col gap-0 rounded-none border-hairline bg-surface-card p-0 text-ink shadow-none transition-none data-[state=open]:animate-none data-[state=closed]:animate-none"
          overlayClassName="bg-ink/40 data-[state=open]:animate-none data-[state=closed]:animate-none"
          closeClassName="hidden"
          onCloseAutoFocus={event => {
            event.preventDefault();
            trigger.current?.focus();
          }}
        >
          <SheetTitle className="sr-only">Workspace sidebar</SheetTitle>
          <SheetDescription className="sr-only">Navigate between workspace pages.</SheetDescription>
          <WorkspaceNavigation counts={counts} onNavigate={() => setOpenMobile(false)}
            account={{ businessName: showroomName, userName, userImage, dark, toggleTheme }} />
        </SheetContent>
      </Sheet>
      <div className={cn(styles.contentFrame, "min-w-0 flex-1 bg-surface-soft")}>
        <header className={styles.topbar}>
          <div className={styles.topbarStart}>
            <SidebarTrigger
              ref={trigger}
              className={cn(
                cn("size-[30px] shrink-0 rounded-control border border-transparent bg-transparent text-body transition-colors hover:border-hairline hover:bg-surface-card hover:text-ink focus-visible:ring-0 motion-reduce:transition-none", styles.sidebarTrigger),
                open && "desktop:hidden",
                focusClass,
              )}
              onClick={() => { if (!isMobile) requestAnimationFrame(() => collapse.current?.focus()); }}
              aria-label="Toggle workspace sidebar"
              aria-controls={isMobile ? (openMobile ? "workspace-mobile-sidebar" : undefined) : "workspace-sidebar"}
              aria-expanded={isMobile ? openMobile : open}
            ><Menu size={18} aria-hidden="true" /></SidebarTrigger>
            <PageBreadcrumb businessName={showroomName} pathname={pathname} />
          </div>
          {pathname?.startsWith("/dashboard") && <DashboardTopbarActions />}
          {!pathname?.startsWith("/dashboard") && <WorkspaceTopbarActions />}
        </header>
        {!online && <p role="status" className="border-b border-hairline px-4 py-2 text-detail text-muted">
          Offline. Previously loaded data may be available.
        </p>}
        <SessionSyncStatus />
        <main id="workspace-main" tabIndex={-1} className={cn(styles.contentMain, "min-w-0 w-full focus:outline-none")}>
          {children}
        </main>
      </div>
    </>
  );
}

function WorkspaceTopbarActions() {
  return <div className={styles.topbarActions}>
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="icon" className={cn(styles.headerAction, styles.headerIcon)} aria-label="Notifications">
          <Bell size={16} aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64 p-3">
        <DropdownMenuLabel className="px-1 text-detail font-semibold">Notifications</DropdownMenuLabel>
        <p className="px-1 pb-1 pt-2 text-caption text-muted">You’re all caught up.</p>
      </DropdownMenuContent>
    </DropdownMenu>
    <Button asChild variant="ink" className={styles.headerAction}>
      <Link href="/sessions/create"><Plus size={14} aria-hidden="true" /><span className="vizora-compact-action-label">Create session</span></Link>
    </Button>
  </div>;
}

function PageBreadcrumb({ businessName, pathname }: { businessName: string; pathname: string | null }) {
  const current = pathname?.startsWith("/dashboard") ? "Dashboard"
    : pathname?.startsWith("/onboarding") ? "Showroom setup"
    : pathname?.startsWith("/sessions") ? "Customer Sessions"
    : pathname?.startsWith("/estimates") ? "Estimates"
    : pathname?.startsWith("/analytics") ? "Analytics"
    : pathname?.startsWith("/administration") ? "Administration"
    : pathname?.startsWith("/team") ? "Team"
    : pathname?.startsWith("/projects") ? "Projects"
    : pathname?.startsWith("/products") ? "Products"
    : pathname?.startsWith("/catalog") ? "Catalogue"
    : pathname?.startsWith("/design-studio") ? "Design Studio"
    : pathname?.startsWith("/settings") ? "Settings" : "Workspace";

  return (
    <nav aria-label="Breadcrumb" className={styles.breadcrumb}>
      <span aria-current="page">{current}</span><span className={cn(styles.breadcrumbSeparator, "vizora-priority-secondary")} aria-hidden="true">/</span>
      <span className={cn(styles.breadcrumbSub, "vizora-priority-secondary")} title={businessName}>{businessName}</span>
    </nav>
  );
}

function AccountMenu({ businessName, userName, userImage, dark, toggleTheme, sidebar = false }: {
  businessName: string;
  userName?: string | null;
  userImage?: string | null;
  dark: boolean;
  toggleTheme: () => void;
  sidebar?: boolean;
}) {
  const { role, setRole, isRolePending, salesMember } = useWorkspaceRole();
  const pathname = usePathname();
  const logoutForm = useRef<HTMLFormElement>(null);
  const displayName = userName?.trim() || businessName;
  const initials = userName ? getInitials(userName) : "";

  const avatar = (size: string) => (
    <Avatar className={size}>
      {userImage ? <AvatarImage src={userImage} alt="" /> : null}
      <AvatarFallback className="bg-accent-soft text-caption font-semibold text-accent">
        {initials || <UserRound size={16} aria-hidden="true" />}
      </AvatarFallback>
    </Avatar>
  );

  return (
    <>
      {/* Kept outside the menu portal so the sign-out submit never depends on menu content being mounted. */}
      <form ref={logoutForm} method="post" action="/auth/session" hidden>
        <input type="hidden" name="intent" value="logout" />
      </form>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label="Account menu"
            className={cn(
              sidebar
                ? "flex min-h-11 w-full min-w-0 items-center justify-start gap-2.5 rounded-control border border-transparent px-2 text-left text-body transition-colors hover:bg-surface-elevated data-[state=open]:border-hairline data-[state=open]:bg-surface-elevated motion-reduce:transition-none"
                : "flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-control border border-transparent px-1 text-body transition-colors hover:bg-surface-card data-[state=open]:border-hairline data-[state=open]:bg-surface-card sm:px-2 motion-reduce:transition-none",
              sidebar && styles.sidebarAccountTrigger,
              focusClass,
            )}
          >
            {avatar("size-8 shrink-0 border border-hairline")}
            {sidebar ? <span className={styles.sidebarAccountMeta}><span className="block truncate text-label font-semibold text-ink">{userName?.trim() || "Account"}</span><span className="block truncate text-caption text-muted">{role === "owner" ? "Showroom Owner" : "Sales"}</span></span> : <span className="hidden text-label font-medium sm:inline">{role === "owner" ? "Owner view" : "Sales view"}</span>}
            <ChevronDown size={14} aria-hidden="true" className={cn("shrink-0 text-muted", !sidebar && "hidden sm:block")} />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={8} aria-label="Account options" className="z-50 w-72 max-w-[calc(100vw-2rem)] rounded-lg border border-hairline bg-surface-soft p-2 text-ink shadow-xl">
          <DropdownMenuLabel className="flex items-center gap-3 px-3 py-3 font-normal">
            {avatar("size-10 shrink-0")}
            <div className="min-w-0">
              <p className="truncate text-detail font-semibold text-ink">{displayName}</p>
              <p className="truncate text-caption text-muted">
                {userName ? `${businessName} · ` : ""}{role === "owner" ? "Owner" : "Sales"}
              </p>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator className="-mx-2 my-2 h-px bg-hairline" />
          {!salesMember && <DropdownMenuItem disabled={isRolePending} onSelect={() => setRole(role === "owner" ? "sales" : "owner")} className="cursor-pointer gap-3 rounded-md px-3 py-2.5 text-detail text-ink focus:bg-accent-soft focus:text-ink data-[highlighted]:bg-accent-soft data-[disabled]:opacity-50">
            <ArrowLeftRight size={16} aria-hidden="true" /> Switch to {role === "owner" ? "Sales" : "Owner"}
          </DropdownMenuItem>}
          {role === "owner" ? (
            <DropdownMenuItem asChild className="cursor-pointer gap-3 rounded-md px-3 py-2.5 text-detail text-ink focus:bg-accent-soft focus:text-ink data-[highlighted]:bg-accent-soft data-[disabled]:opacity-50">
              <Link href="/settings" aria-current={pathname === "/settings" ? "page" : undefined}>
                <Settings size={16} aria-hidden="true" /> Account settings
              </Link>
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem disabled className="cursor-pointer gap-3 rounded-md px-3 py-2.5 text-detail text-ink focus:bg-accent-soft focus:text-ink data-[highlighted]:bg-accent-soft data-[disabled]:opacity-50">
              <Settings size={16} aria-hidden="true" /> Account settings
              <Lock size={12} aria-label="Owner only" className="ml-auto" />
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={toggleTheme} className="cursor-pointer gap-3 rounded-md px-3 py-2.5 text-detail text-ink focus:bg-accent-soft focus:text-ink data-[highlighted]:bg-accent-soft data-[disabled]:opacity-50">
            {dark ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
            {dark ? "Light theme" : "Dark theme"}
          </DropdownMenuItem>
          <DropdownMenuSeparator className="-mx-2 my-2 h-px bg-hairline" />
          <DropdownMenuItem onSelect={() => logoutForm.current?.requestSubmit()} className="cursor-pointer gap-3 rounded-md px-3 py-2.5 text-detail text-ink focus:bg-accent-soft focus:text-ink data-[highlighted]:bg-accent-soft data-[disabled]:opacity-50">
            <LogOut size={16} aria-hidden="true" /> Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}

function WorkspaceNavigation({ counts, rail = false, onNavigate, account, collapseControl }: {
  counts: NavigationCounts;
  rail?: boolean;
  collapseControl?: ReactNode;
  onNavigate?: () => void;
  account: { businessName: string; userName?: string | null; userImage?: string | null; dark: boolean; toggleTheme: () => void };
}) {
  const pathname = usePathname();
  const { role, salesMember } = useWorkspaceRole();
  return (
    <nav data-rail={rail || undefined} aria-label="Workspace navigation" className={cn(styles.navigationRoot, "flex min-h-0 flex-1 flex-col text-ink")}>
      <div className={cn(styles.brandContainer, "shrink-0 border-b border-hairline px-3")}>
        <Link href={salesMember ? "/sessions" : "/products"} aria-label="Vizora workspace home" onClick={onNavigate}
          className={cn(styles.brand, "flex h-[calc(3.5rem-1px)] items-center gap-2.5 rounded-control px-2", focusClass)}>
          <Image src="/brand/vizora-app-icon.svg" alt="" width={26} height={26} className="shrink-0" />
          <span className={cn(styles.label, "min-w-0 leading-tight")}>
            <span className={styles.brandWordmark}>Vizora</span>
          </span>
        </Link>
        {collapseControl}
      </div>
      <div className={cn(styles.navigationList, "min-h-0 flex-1 overflow-y-auto px-3 py-4")}>
        {navSections.filter(section => !salesMember || section.label === "Workspace").map(section => <section key={section.label} className="mb-5 last:mb-0">
          {!rail && <h2 className="mb-2 px-2.5 text-caption font-semibold uppercase tracking-[0.14em] text-muted">{section.label}</h2>}
          <ul className={cn("flex flex-col gap-1", styles.navigationItems)}>
        {section.items.filter(item => salesMember ? isSalesWorkspacePath(item.href) : role === "owner" || !isOwnerOnlyWorkspacePath(item.href)).map(item => {
          const active = pathname === item.href || pathname?.startsWith(`${item.href}/`)
            || (item.href === "/catalogue" && pathname?.startsWith("/catalog/"));
          const count = "countKey" in item ? counts[item.countKey] : undefined;
          return (
            <li key={item.href}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Link
                    href={item.href}
                    aria-label={item.label}
                    aria-current={active ? "page" : undefined}
                    onClick={onNavigate}
                    className={cn(
                      "group relative flex min-h-11 items-center gap-2.5 rounded-control px-2.5 text-detail transition-colors motion-reduce:transition-none",
                      styles.navigationItem,
                      active
                        ? "font-semibold text-ink"
                        : "text-muted hover:text-ink",
                      focusClass,
                    )}
                  >
                    <item.icon size={17} className="shrink-0" aria-hidden="true" />
                    <span className={cn(styles.label, "min-w-0 flex-1 truncate")}>{item.label}</span>
                    {count !== undefined && count > 0 && (
                      <span
                        aria-hidden="true"
                        className={cn(
                          styles.label,
                          "shrink-0 text-caption font-medium tabular-nums text-muted",
                        )}
                      >
                        {count}
                      </span>
                    )}
                  </Link>
                </TooltipTrigger>
                {rail && (
                  <TooltipContent side="right" className="rounded-md border border-hairline bg-surface-soft text-ink animate-none data-[state=closed]:animate-none">
                    {item.label}
                  </TooltipContent>
                )}
              </Tooltip>
            </li>
          );
        })}
          </ul>
        </section>)}
      </div>
      <div className={cn(styles.accountFooter, rail && styles.accountFooterRail)}>
        <AccountMenu {...account} sidebar />
      </div>
    </nav>
  );
}
