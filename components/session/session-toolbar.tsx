
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutGrid,
  FileText,
  Bookmark,
  GitCompareArrows,
  MessageSquare,
  UserRound,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ShareSelectionButton } from "@/components/session/share-selection-button";
import { Avatar, AvatarFallback, AvatarGroup } from "@/components/ui/avatar";

interface SessionToolbarProps {
  sessionId: string;
  sessionTitle: string;
  showroom: string;
  customerName?: string;
  viewerCount: number;
  share?: boolean;
  canRequestEstimate?: boolean;
}

export function SessionToolbar({ sessionId, sessionTitle, showroom, customerName, viewerCount, share = false, canRequestEstimate = false }: SessionToolbarProps) {
  const pathname = usePathname();
  const basePath = `/session/${sessionId}`;

  const tabs = [
    {
      label: share ? "Design Studio" : "Products",
      href: basePath,
      icon: LayoutGrid,
    },
    {
      label: share ? "My Selections" : "Shortlist",
      href: `${basePath}/shortlist`,
      icon: Bookmark,
    },
    {
      label: "Compare",
      href: `${basePath}/compare`,
      icon: GitCompareArrows,
    },
    ...(share ? [{ label: "Estimates", href: `${basePath}/estimates`, icon: FileText }] : []),
    {
      label: "Notes",
      href: `${basePath}/notes`,
      icon: MessageSquare,
    },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[#e5e5e5] bg-white/95 backdrop-blur">
      <div className="mx-auto flex min-h-16 max-w-[1440px] flex-wrap items-center gap-x-6 px-4 sm:px-6 lg:px-8">
        <div className="order-1 flex min-w-0 flex-1 items-center gap-3 py-2.5 sm:gap-4 min-[1180px]:order-none">
          <Link href={basePath} aria-label="Vizora home" className="flex shrink-0 items-center gap-2 text-[#292826]">
            <span className="grid size-8 place-items-center rounded-md bg-[#292826] text-sm font-semibold text-white">V</span>
            <span className="text-lg font-semibold tracking-tight">Vizora</span>
          </Link>
          <span aria-hidden="true" className="hidden h-6 w-px bg-[#e5e5e5] sm:block" />
          <SessionContext className="hidden min-w-0 min-[640px]:block" sessionTitle={sessionTitle} showroom={showroom} customerName={customerName} compact />
        </div>

        <div className="order-2 ml-auto flex shrink-0 items-center gap-2 min-[1180px]:ml-0">
          <div className="hidden min-[1320px]:block"><ViewerGroup count={viewerCount} /></div>
          {share && <ShareSelectionButton path={basePath} compactOnMobile />}
          {share && canRequestEstimate && <Link href={`${basePath}/estimates`} className="inline-flex min-h-11 items-center rounded-full bg-[#5c6c88] px-3 text-xs font-medium text-white hover:bg-[#4d5c76] desktop:min-h-9 min-[1180px]:px-4">Request estimate</Link>}
        </div>

        <SessionContext className="order-3 w-full min-w-0 min-[640px]:hidden" sessionTitle={sessionTitle} showroom={showroom} customerName={customerName} />

        <nav aria-label="Session workspace" className="order-4 min-[1180px]:order-1 -mx-4 flex w-[calc(100%+2rem)] min-w-0 items-center gap-0 overflow-x-auto border-t border-[#eeeeee] px-3 min-[481px]:gap-1 min-[481px]:px-4 min-[1180px]:mx-0 min-[1180px]:w-auto min-[1180px]:self-stretch min-[1180px]:border-0 min-[1180px]:px-0">
          {tabs.map((tab) => {
            const active =
              tab.href === basePath
                ? pathname === basePath
                : pathname.startsWith(tab.href);

            const Icon = tab.icon;

            return (
              <Link
                key={tab.href}
                aria-current={active ? "page" : undefined}
                href={tab.href}
                className={cn(
                  "relative inline-flex min-h-11 shrink-0 items-center gap-1.5 border-b-2 px-1.5 text-xs font-medium transition-colors min-[640px]:gap-2 min-[640px]:px-3 min-[640px]:text-sm",
                  active
                    ? "border-[#292826] text-[#000]"
                    : "border-transparent text-[#767676] hover:text-[#292826]"
                )}
              >
                <Icon className="hidden size-4 min-[640px]:block" />
                <span className={share && tab.href === basePath ? "max-[480px]:sr-only" : undefined}>{tab.label}</span>
                {share && tab.href === basePath && <span aria-hidden className="min-[481px]:hidden">Studio</span>}
              </Link>
            );
          })}
        </nav>

      </div>
    </header>
  );
}

function SessionContext({
  sessionTitle,
  showroom,
  customerName,
  compact = false,
  className,
}: {
  sessionTitle: string;
  showroom: string;
  customerName?: string;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
        <span className={cn("truncate text-sm font-semibold tracking-[-0.2px] text-[#292826]", compact ? "max-w-[18ch]" : "max-w-full whitespace-normal break-words")} title={sessionTitle}>{sessionTitle}</span>
        <span className="rounded-full bg-[#eaf5e9] px-2 py-0.5 text-[11px] font-medium text-[#4c8255]">Active</span>
      </div>
      <p className={cn("text-[11px] leading-4 text-[#767676]", compact && "truncate")}>
        {showroom}{customerName ? ` · Selection for ${customerName}` : " · Showroom selection"}
      </p>
    </div>
  );
}

function ViewerGroup({ count }: { count: number }) {
  const visible = Math.min(count, 3);
  return (
    <div role="group" className="flex items-center gap-2" aria-label={`${count} unique viewers`} title={`${count} unique viewers`}>
      <AvatarGroup aria-hidden="true" className="grayscale">
        {Array.from({ length: visible }, (_, index) => (
          <Avatar key={index} className="size-8">
            <AvatarFallback className={cn("bg-[#eeeae6] text-[#767676]", index % 2 ? "bg-[#f5f4f2]" : "")}>
              <UserRound className="size-4" />
            </AvatarFallback>
          </Avatar>
        ))}
        {count > 3 && <span className="grid size-8 place-items-center rounded-full bg-[#eeeae6] text-[10px] font-medium text-[#6b6b6b]">+{count - 3}</span>}
      </AvatarGroup>
      <span className="hidden whitespace-nowrap text-xs text-[#6b6b6b] sm:inline">{count === 0 ? "No views yet" : `${count} viewed`}</span>
    </div>
  );
}
