"use client";

import Link from "next/link";
import { CalendarDays, Check, ChevronDown, Plus } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ReminderBell } from "./reminders";
import styles from "./workspace-frame.module.css";

const periods = [7, 30, 90] as const;

export function DashboardTopbarActions() {
  const searchParams = useSearchParams();
  const requested = Number(searchParams.get("days"));
  const days = periods.find(period => period === requested) ?? 30;

  return <div className={styles.topbarActions}>
    <ReminderBell className={styles.headerAction + " " + styles.headerIcon} />
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className={styles.headerAction} aria-label={`Reporting period: Last ${days} days`}>
          <CalendarDays size={15} aria-hidden="true" /> <span className="vizora-compact-action-label">Last {days} days</span> <ChevronDown size={14} aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        {periods.map(period => <DropdownMenuItem key={period} asChild>
          <Link href={period === 30 ? "/dashboard" : `/dashboard?days=${period}`} scroll={false} aria-current={days === period ? "page" : undefined} className="justify-between">
            Last {period} days {days === period && <Check aria-hidden="true" />}
          </Link>
        </DropdownMenuItem>)}
      </DropdownMenuContent>
    </DropdownMenu>
    <Button asChild variant="default" className={styles.headerAction}><Link href="/sessions?create=1"><Plus size={15} aria-hidden="true" /><span className="vizora-compact-action-label">Create session</span></Link></Button>
  </div>;
}
