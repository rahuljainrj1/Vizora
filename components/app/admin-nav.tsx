"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Boxes,
  BookOpen,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Sun,
  PencilRuler,
  Settings,
  UserRound,
  UsersRound,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useBootstrapQuery, useSessionsQuery } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { useWorkspaceRole } from "@/components/app/workspace-role-context";
import { Skeleton } from "@/components/app/workspace-feedback";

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

export function AdminNav({ businessName, initialDark = false }: {
  businessName: string; initialDark?: boolean;
}) {
  const [dark, setDark] = useState(initialDark);
  const [open, setOpen] = useState(false);
  const { data: bootstrap, isLoading: bootstrapLoading } = useBootstrapQuery();
  const { data: sessionData, isLoading: sessionsLoading } = useSessionsQuery();
  const counts: NavigationCounts = {
    products: bootstrap?.products.length,
    catalogs: bootstrap?.catalogs.length,
    sessions: sessionData?.sessions.length,
  };

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeNavigation = () => setOpen(false);

    desktop.addEventListener("change", closeNavigation);
    window.addEventListener("popstate", closeNavigation);

    return () => {
      desktop.removeEventListener("change", closeNavigation);
      window.removeEventListener("popstate", closeNavigation);
    };
  }, []);

  const sidebar = (
    <SidebarContent
      counts={counts}
      countsLoading={bootstrapLoading || sessionsLoading}
      onNavigate={() => setOpen(false)}
    />
  );

  return (
    <>
      <header
        data-workspace-theme={dark ? "dark" : "light"}
        className="sticky top-0 z-30 flex h-[calc(4rem+env(safe-area-inset-top))] items-center gap-3 border-b border-hairline bg-surface-soft px-4 pt-[env(safe-area-inset-top)]"
      >
        <span className="vizora-stripe absolute inset-x-0 top-0 h-1" aria-hidden="true" />
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <button
              type="button"
              aria-label="Open workspace navigation"
              aria-expanded={open}
              className="grid size-11 shrink-0 place-items-center rounded-lg text-body transition-colors hover:bg-surface-card hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink motion-reduce:transition-none lg:hidden"
            >
              <Menu className="size-5" aria-hidden="true" />
            </button>
          </DialogTrigger>
          <DialogContent className="left-0 top-0 h-dvh max-h-none w-[min(86vw,320px)] max-w-[320px] translate-x-0 translate-y-0 rounded-none border-y-0 border-l-0 bg-surface-soft px-0 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] shadow-overlay transition-transform duration-150 ease-out data-[state=closed]:-translate-x-full data-[state=open]:translate-x-0 motion-reduce:transition-none lg:hidden">
            <DialogTitle className="sr-only">Workspace navigation</DialogTitle>
            <DialogDescription className="sr-only">
              Navigate your {businessName} workspace.
            </DialogDescription>
            {sidebar}
          </DialogContent>
        </Dialog>

        <Link
          href="/products"
          aria-label="Vizora workspace home"
          className="flex min-w-0 items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink"
        >
          <Image src="/brand/vizora-app-icon.svg" alt="" width={36} height={36} className="shrink-0 rounded-control" />
          <span className="min-w-0 leading-none">
            <span className="block truncate text-sm font-semibold tracking-[-0.02em] text-ink">Vizora</span>
            <span className="mt-1 block truncate text-[11px] text-body">{businessName}</span>
          </span>
        </Link>
        <AccountMenu businessName={businessName} dark={dark} toggleTheme={() => {
          const next = !dark;
          setDark(next);
          document.cookie = `vizora-workspace-theme=${next ? "dark" : "light"}; Path=/; Max-Age=31536000; SameSite=Lax`;
        }} />
      </header>

      <aside
        aria-label="Workspace sidebar"
        className="fixed bottom-0 left-0 top-[calc(4rem+env(safe-area-inset-top))] z-20 hidden w-56 border-r border-hairline bg-surface-soft lg:block"
      >
        {sidebar}
      </aside>
    </>
  );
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

function SidebarContent({
  counts,
  countsLoading,
  onNavigate,
}: {
  counts: NavigationCounts;
  countsLoading: boolean;
  onNavigate: () => void;
}) {
  const pathname = usePathname();

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-3 py-5">
        <p className="uppercase-label mb-2 px-3 text-muted">Workspace</p>
        <nav aria-label="Workspace navigation" className="space-y-1">
          {navItems.map((item) => {
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            const count =
              "countKey" in item
                ? counts[item.countKey as keyof NavigationCounts]
                : undefined;

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group workspace-nav-item relative flex min-h-11 items-center gap-3 rounded-control px-3 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring motion-reduce:transition-none",
                  active
                    ? "bg-accent-soft text-ink"
                    : "text-body hover:bg-surface-card hover:text-ink",
                )}
              >
                {active ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-2.5 left-0 w-0.5 rounded-full bg-accent"
                  />
                ) : null}
                <item.icon
                  className={cn(
                    "size-[18px] shrink-0 transition-colors motion-reduce:transition-none",
                    active ? "text-accent" : "text-muted group-hover:text-body",
                  )}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                {typeof count === "number" ? (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "inline-flex min-w-6 place-items-center rounded-badge px-1.5 py-1 text-[11px] font-semibold leading-none",
                      active
                        ? "bg-surface-soft text-body"
                        : "bg-surface-elevated text-muted",
                    )}
                  >
                    {count}
                  </span>
                ) : countsLoading && "countKey" in item ? (
                  <Skeleton className="h-4 w-6" />
                ) : null}
              </Link>
            );
          })}
        </nav>
      </div>


    </div>
  );
}
