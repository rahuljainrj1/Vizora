
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutGrid,
  Bookmark,
  GitCompareArrows,
  MessageSquare,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface SessionToolbarProps {
  sessionId: string;
}

export function SessionToolbar({ sessionId }: SessionToolbarProps) {
  const pathname = usePathname();
  const basePath = `/session/${sessionId}`;

  const tabs = [
    {
      label: "Products",
      href: basePath,
      icon: LayoutGrid,
    },
    {
      label: "Shortlist",
      href: `${basePath}/shortlist`,
      icon: Bookmark,
    },
    {
      label: "Compare",
      href: `${basePath}/compare`,
      icon: GitCompareArrows,
    },
    {
      label: "Notes",
      href: `${basePath}/notes`,
      icon: MessageSquare,
    },
  ];

  return (
    <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href={basePath} className="flex items-center gap-2">
          <div className="flex size-8 items-center justify-center rounded-lg bg-foreground text-background font-semibold">
            V
          </div>
          <span className="text-lg font-semibold tracking-tight">Vizora</span>
        </Link>

        <nav className="flex h-full items-center gap-1 overflow-x-auto">
          {tabs.map((tab) => {
            const active =
              tab.href === basePath
                ? pathname === basePath
                : pathname.startsWith(tab.href);

            const Icon = tab.icon;

            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={cn(
                  "inline-flex h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors",
                  active
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                )}
              >
                <Icon className="size-4" />
                {tab.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
