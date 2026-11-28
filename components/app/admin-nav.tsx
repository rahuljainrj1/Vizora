"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Boxes, BookOpen, Settings, UsersRound } from "lucide-react";
import { useBootstrapQuery, useSessionsQuery } from "@/lib/queries";
import { cn } from "@/lib/utils";

const navItems = [
  { href: "/products", label: "Products", icon: Boxes, countKey: "products" },
  { href: "/catalog", label: "Catalog", icon: BookOpen, countKey: "catalogs" },
  { href: "/sessions", label: "Sessions", icon: UsersRound, countKey: "sessions" },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

type HeaderCounts = {
  products?: number;
  catalogs?: number;
  sessions?: number;
};

export function AdminNav() {
  const pathname = usePathname();
  const { data: bootstrap } = useBootstrapQuery();
  const { data: sessionData } = useSessionsQuery();
  const counts: HeaderCounts = {
    products: bootstrap?.products.length,
    catalogs: bootstrap?.catalogs.length,
    sessions: sessionData?.sessions.length,
  };

  return (
    <nav aria-label="Workspace navigation" className="flex items-center gap-0 sm:gap-1">
      {navItems.map((item) => {
        const active =
          pathname === item.href || pathname.startsWith(`${item.href}/`);
        const count =
          "countKey" in item ? counts[item.countKey as keyof HeaderCounts] : undefined;

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex h-11 min-w-11 items-center justify-center gap-2 rounded-[4px] px-2 text-[13px] font-medium text-body hover:bg-surface-card hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink sm:px-3",
              active &&
                "bg-surface-card text-ink shadow-[inset_0_0_0_1px_var(--hairline)]",
            )}
          >
            <item.icon className="h-4 w-4" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">{item.label}</span>
            {typeof count === "number" ? (
              <span
                aria-hidden="true"
                className={cn(
                  "hidden min-w-5 place-items-center rounded-[2px] px-1.5 py-0.5 text-[11px] font-semibold leading-none lg:grid",
                  active
                    ? "bg-ink text-on-primary"
                    : "bg-surface-elevated text-body",
                )}
              >
                {count}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
