"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeftRight,
  Boxes,
  BookOpen,
  ChevronDown,
  FolderOpen,
  LayoutDashboard,
  Lock,
  LogOut,
  Moon,
  Sun,
  PencilRuler,
  Settings,
  UserRound,
  UsersRound,
} from "lucide-react";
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
import { isOwnerOnlyWorkspacePath } from "@/lib/workspace-role";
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
const navItems = [
  dashboardNavItem,
  productsNavItem,
  catalogueNavItem,
  sessionsNavItem,
  projectsNavItem,
  designStudioNavItem,
];

type NavigationCounts = {
  products?: number;
  catalogs?: number;
  sessions?: number;
};

const WIDE_QUERY = "(width >= 1280px)";
const DESKTOP_QUERY = "(width >= 768px)";
const focusClass = "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent";
type SidebarOverride = "medium-expanded" | "wide-collapsed";

function subscribeWide(listener: () => void) {
  const query = window.matchMedia(WIDE_QUERY);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

function getInitials(name: string) {
  return (name.match(/[\p{L}\p{N}]+/gu) ?? []).slice(0, 2).map(word => word[0]).join("").toUpperCase();
}

export function WorkspaceFrame({ businessName, logoUrl, userName, userImage, initialDark = false, children }: {
  businessName: string;
  /** Showroom logo. Falls back to business initials when absent. */
  logoUrl?: string | null;
  /** Signed-in person. Falls back to a generic user icon when absent. */
  userName?: string | null;
  userImage?: string | null;
  initialDark?: boolean;
  children: ReactNode;
}) {
  const [dark, setDark] = useState(initialDark);
  const [override, setOverride] = useState<SidebarOverride>();
  const wide = useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE_QUERY).matches, () => true);
  const expanded = wide ? override !== "wide-collapsed" : override === "medium-expanded";

  useEffect(() => {
    const desktop = window.matchMedia(DESKTOP_QUERY);
    const reset = () => setOverride(undefined);
    const unsubscribeWide = subscribeWide(reset);
    desktop.addEventListener("change", reset);
    return () => {
      unsubscribeWide();
      desktop.removeEventListener("change", reset);
    };
  }, []);

  function toggleTheme() {
    const next = !dark;
    setDark(next);
    document.cookie = `vizora-workspace-theme=${next ? "dark" : "light"}; Path=/; Max-Age=31536000; SameSite=Lax`;
  }

  return (
    <SidebarProvider
      open={expanded}
      onOpenChange={open => setOverride(open === wide ? undefined : wide ? "wide-collapsed" : "medium-expanded")}
      persistOpen={false}
      data-workspace-theme={dark ? "dark" : "light"}
      data-override={override}
      className={styles.frame}
      style={{ "--sidebar-width": "var(--workspace-current-width)" } as CSSProperties}
    >
      <WorkspaceShell
        businessName={businessName}
        logoUrl={logoUrl}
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

function WorkspaceShell({ businessName, logoUrl, userName, userImage, dark, toggleTheme, children }: {
  businessName: string;
  logoUrl?: string | null;
  userName?: string | null;
  userImage?: string | null;
  dark: boolean;
  toggleTheme: () => void;
  children: ReactNode;
}) {
  const { isMobile, open, openMobile, setOpenMobile } = useSidebar();
  const { data: navigation } = useNavigationQuery();
  const online = useWorkspaceOnline();
  const showroomName = navigation?.vendor.business_name?.trim() || businessName;
  const showroomLogo = navigation?.vendor.logo_url || logoUrl;
  const counts: NavigationCounts = navigation ?? {};
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isMobile) setOpenMobile(false);
  }, [isMobile, setOpenMobile]);

  return (
    <>
      <Sidebar variant="sidebar" collapsible="icon" responsiveIcon className="border-hairline motion-reduce:transition-none">
        <div id="workspace-sidebar" className={cn(styles.desktopSidebar, "flex h-full min-h-0 flex-col bg-surface-card")}>
          <WorkspaceNavigation counts={counts} rail={!open} />
        </div>
      </Sidebar>
      <Sheet open={isMobile && openMobile} onOpenChange={setOpenMobile}>
        <SheetContent
          id="workspace-mobile-sidebar"
          side="left"
          className="flex w-72 max-w-[86vw] flex-col gap-0 rounded-none border-hairline bg-surface-card p-0 text-ink shadow-none transition-none data-[state=open]:animate-none data-[state=closed]:animate-none"
          overlayClassName="bg-ink/40 data-[state=open]:animate-none data-[state=closed]:animate-none"
          closeClassName={cn(
            "right-3 top-3 grid size-11 place-items-center rounded-md opacity-100 ring-offset-0 transition-none hover:bg-accent-soft focus:ring-0 data-[state=open]:bg-transparent",
            focusClass,
          )}
          onCloseAutoFocus={event => {
            event.preventDefault();
            trigger.current?.focus();
          }}
        >
          <SheetTitle className="sr-only">Workspace sidebar</SheetTitle>
          <SheetDescription className="sr-only">Navigate between workspace pages.</SheetDescription>
          <WorkspaceNavigation counts={counts} onNavigate={() => setOpenMobile(false)} />
        </SheetContent>
      </Sheet>
      <div className={cn(styles.contentFrame, "min-w-0 flex-1 bg-surface-soft")}>
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 border-b border-hairline bg-surface-soft px-3 sm:gap-4 sm:px-5 xl:px-6">
          <SidebarTrigger
            ref={trigger}
            className={cn(
              "size-11 shrink-0 rounded-control border border-hairline bg-surface-soft text-body transition-colors hover:bg-surface-card hover:text-ink focus-visible:ring-0 motion-reduce:transition-none",
              focusClass,
            )}
            aria-label="Toggle workspace sidebar"
            aria-controls={isMobile ? (openMobile ? "workspace-mobile-sidebar" : undefined) : "workspace-sidebar"}
            aria-expanded={isMobile ? openMobile : open}
          />
          <ShowroomIdentity businessName={showroomName} logoUrl={showroomLogo} />
          <AccountMenu
            businessName={showroomName}
            userName={userName}
            userImage={userImage}
            dark={dark}
            toggleTheme={toggleTheme}
          />
        </header>
        {!online && <p role="status" className="border-b border-hairline px-4 py-2 text-sm text-muted">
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

function ShowroomIdentity({ businessName, logoUrl }: {
  businessName: string;
  logoUrl?: string | null;
}) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
      <Avatar className="size-9 shrink-0 rounded-control border border-hairline bg-surface-card sm:size-10">
        {logoUrl && <AvatarImage src={logoUrl} alt="" className="object-contain p-1" />}
        <AvatarFallback className="rounded-control bg-surface-elevated text-xs font-semibold text-ink">
          {getInitials(businessName) || <UserRound size={16} aria-hidden="true" />}
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0">
        <p className="text-[11px] leading-4 text-muted">Showroom</p>
        <p className="truncate text-sm font-semibold leading-5 tracking-tight text-ink sm:text-base" title={businessName}>{businessName}</p>
      </div>
    </div>
  );
}

function AccountMenu({ businessName, userName, userImage, dark, toggleTheme }: {
  businessName: string;
  userName?: string | null;
  userImage?: string | null;
  dark: boolean;
  toggleTheme: () => void;
}) {
  const { role, setRole, isRolePending } = useWorkspaceRole();
  const pathname = usePathname();
  const logoutForm = useRef<HTMLFormElement>(null);
  const displayName = userName?.trim() || businessName;
  const initials = userName ? getInitials(userName) : "";

  const avatar = (size: string) => (
    <Avatar className={size}>
      {userImage ? <AvatarImage src={userImage} alt="" /> : null}
      <AvatarFallback className="bg-accent-soft text-xs font-semibold text-accent">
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
              "flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-control border border-transparent px-1 text-body transition-colors hover:bg-surface-card data-[state=open]:border-hairline data-[state=open]:bg-surface-card sm:px-2 motion-reduce:transition-none",
              focusClass,
            )}
          >
            {avatar("size-8 shrink-0 border border-hairline")}
            <span className="hidden text-xs font-medium sm:inline">{role === "owner" ? "Owner view" : "Sales view"}</span>
            <ChevronDown size={14} aria-hidden="true" className="hidden text-muted sm:block" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={8} aria-label="Account options" className="z-50 w-72 max-w-[calc(100vw-2rem)] rounded-lg border border-hairline bg-surface-soft p-2 text-ink shadow-xl">
          <DropdownMenuLabel className="flex items-center gap-3 px-3 py-3 font-normal">
            {avatar("size-10 shrink-0")}
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">{displayName}</p>
              <p className="truncate text-xs text-muted">
                {userName ? `${businessName} · ` : ""}{role === "owner" ? "Owner" : "Sales"}
              </p>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator className="-mx-2 my-2 h-px bg-hairline" />
          <DropdownMenuItem disabled={isRolePending} onSelect={() => setRole(role === "owner" ? "sales" : "owner")} className="cursor-pointer gap-3 rounded-md px-3 py-2.5 text-sm text-ink focus:bg-accent-soft focus:text-ink data-[highlighted]:bg-accent-soft data-[disabled]:opacity-50">
            <ArrowLeftRight size={16} aria-hidden="true" /> Switch to {role === "owner" ? "Sales" : "Owner"}
          </DropdownMenuItem>
          {role === "owner" ? (
            <DropdownMenuItem asChild className="cursor-pointer gap-3 rounded-md px-3 py-2.5 text-sm text-ink focus:bg-accent-soft focus:text-ink data-[highlighted]:bg-accent-soft data-[disabled]:opacity-50">
              <Link href="/settings" aria-current={pathname === "/settings" ? "page" : undefined}>
                <Settings size={16} aria-hidden="true" /> Account settings
              </Link>
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem disabled className="cursor-pointer gap-3 rounded-md px-3 py-2.5 text-sm text-ink focus:bg-accent-soft focus:text-ink data-[highlighted]:bg-accent-soft data-[disabled]:opacity-50">
              <Settings size={16} aria-hidden="true" /> Account settings
              <Lock size={12} aria-label="Owner only" className="ml-auto" />
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={toggleTheme} className="cursor-pointer gap-3 rounded-md px-3 py-2.5 text-sm text-ink focus:bg-accent-soft focus:text-ink data-[highlighted]:bg-accent-soft data-[disabled]:opacity-50">
            {dark ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
            {dark ? "Light theme" : "Dark theme"}
          </DropdownMenuItem>
          <DropdownMenuSeparator className="-mx-2 my-2 h-px bg-hairline" />
          <DropdownMenuItem onSelect={() => logoutForm.current?.requestSubmit()} className="cursor-pointer gap-3 rounded-md px-3 py-2.5 text-sm text-ink focus:bg-accent-soft focus:text-ink data-[highlighted]:bg-accent-soft data-[disabled]:opacity-50">
            <LogOut size={16} aria-hidden="true" /> Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}

function WorkspaceNavigation({ counts, rail = false, onNavigate }: {
  counts: NavigationCounts;
  rail?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const { role } = useWorkspaceRole();
  return (
    <nav aria-label="Workspace navigation" className="flex min-h-0 flex-1 flex-col text-ink">
      <div className={cn(styles.brandContainer, "shrink-0 border-b border-hairline px-3")}>
        <Link href="/products" aria-label="Vizora workspace home" onClick={onNavigate}
          className={cn(styles.brand, "flex h-[calc(3.5rem-1px)] items-center gap-2.5 rounded-control px-2", focusClass)}>
          <Image src="/brand/vizora-app-icon.svg" alt="" width={34} height={34} className="shrink-0" />
          <span className={cn(styles.label, "min-w-0 leading-tight")}>
            <span className="block text-lg font-semibold tracking-tight">Vizora</span>
            <span className="block text-xs text-muted">Workspace</span>
          </span>
        </Link>
      </div>
      <ul className={cn(styles.navigationList, "flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3 py-4")}>
        {navItems.filter(item => role === "owner" || !isOwnerOnlyWorkspacePath(item.href)).map(item => {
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
                      styles.navigationItem,
                      "group relative flex min-h-11 items-center gap-2.5 rounded-control px-2.5 text-sm transition-colors motion-reduce:transition-none",
                      active
                        ? "bg-ink/10 font-semibold text-ink"
                        : "text-muted hover:bg-ink/5 hover:text-ink",
                      focusClass,
                    )}
                  >
                    <item.icon size={17} className="shrink-0" aria-hidden="true" />
                    <span className={cn(styles.label, "min-w-0 flex-1 truncate")}>{item.label}</span>
                    {count !== undefined && (
                      <span
                        aria-hidden="true"
                        className={cn(
                          styles.label,
                          "shrink-0 text-[11px] font-medium tabular-nums text-muted",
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
    </nav>
  );
}
