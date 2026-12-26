"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useReminders } from "@/components/app/reminders";
import { CalendarClock, ArrowRight, FileText, Bookmark, MessageSquare, MessagesSquare, RotateCcw, Link2 } from "lucide-react";
import type { summarizeShowroom } from "@/lib/showroom-insights";
import { Pagination } from "@/components/ui/pagination";
import { completeFollowUp } from "./actions";
import { Button, FilterPill } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import styles from "./dashboard.module.css";

type Items = ReturnType<typeof summarizeShowroom>["followUps"];
const pageSize = 5;
const actions = [
  { icon: MessageSquare, label: "Read notes", tab: "customer" },
  { icon: Bookmark, label: "Review choices", tab: "customer" },
  { icon: MessagesSquare, label: "Review items", tab: "customer" },
  { icon: RotateCcw, label: "View activity", tab: "activity" },
  { icon: Link2, label: "Check link", tab: "overview" },
];
const groups = [
  { label: "All", matches: () => true },
  { label: "Estimates", matches: (p: number) => p < 0 },
  { label: "Notes", matches: (p: number) => p === 0 },
  { label: "Selections", matches: (p: number) => p === 1 || p === 2 },
  { label: "Revisits", matches: (p: number) => p === 3 },
  { label: "Unopened", matches: (p: number) => p === 4 },
];
const date = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

export function FollowUps({ items }: { items: Items }) {
  const reminders = useReminders();
  const [busy, startTransition] = useTransition();
  const [error, setError] = useState(false);
  const canComplete = items.length > 0 && items[0].session.follow_up_handled_through !== undefined;
  function complete(id: string, through: string) {
    setError(false);
    startTransition(async () => {
      try {
        setError(!(await completeFollowUp(id, through)));
      } catch {
        setError(true);
      }
    });
  }
  const [group, setGroup] = useState(0);
  const [offset, setOffset] = useState(0);
  const active = items.some(item => groups[group].matches(item.priority)) ? group : 0;
  const filtered = items.filter(item => groups[active].matches(item.priority));
  const start = offset < filtered.length && active === group ? offset : 0;
  return <Card className={styles.lowerCard}>
    <CardHeader className={styles.lowerHeader}>
      <CardTitle>Suggested follow-ups</CardTitle>
      <Link href="/sessions?status=all" className="vizora-touch inline-flex items-center text-action text-accent">All sessions</Link>
    </CardHeader>
    {items.length > 0 && <div className={styles.filters} role="group" aria-label="Filter by main reason">
      {groups.map(({ label, matches }, index) => {
        const total = items.filter(item => matches(item.priority)).length;
        return total > 0 && <FilterPill key={label} active={active === index} onClick={() => { setGroup(index); setOffset(0); }}>
          {label} <span className={styles.filterCount}>{total}</span>
        </FilterPill>;
      })}
    </div>}
    {error && <p role="alert" className="px-4 py-2 text-detail text-danger">Couldn’t mark this follow-up as done. Try again.</p>}
    {filtered.length > 0 && <div data-schedule={reminders.enabled} data-completion={canComplete} className={styles.columns} aria-hidden="true">
      <span>Customer</span><span>Reason</span><span>Next action</span>
    </div>}
    {filtered.length ? <ul className={styles.compactList}>
      {filtered.slice(start, start + pageSize).map(({ session, priority, status, time, estimateId }) => {
        const { icon: Icon, label, tab } = priority < 0
          ? { icon: FileText, label: estimateId ? "View response" : "View request", tab: "estimates" } : actions[priority];
        const scheduled = reminders.rows.find(row => row.session_id === session.id);
        const name = session.customer_name || session.title;
        return <li key={session.id} className={styles.taskRow}>
          <Link className={styles.task} href={estimateId ? `/sessions/${session.id}/estimates/${estimateId}` : `/sessions?status=all&session=${session.id}&tab=${tab}`}>
            <span className={styles.symbol} data-priority={priority}><Icon size={17} aria-hidden /></span>
            <span className={styles.identity}>
              <strong>{session.customer_name || session.title}</strong>
              <small>{[session.customer_name && session.title, session.assigned_salesperson].filter(Boolean).join(" · ")}</small>
            </span>
            <span className={styles.reason}><span>{status}</span>
              <small>{priority === 4 ? "Created " : "Last activity "}<time dateTime={time}>{date.format(new Date(time))}</time></small>
            </span>
            <span className={styles.next}>{label} <ArrowRight size={14} aria-hidden /></span>
          </Link>
          {reminders.enabled && session.sale && <span aria-hidden="true" />}
          {reminders.enabled && !session.sale && <Button size="icon" variant="ghost" className={styles.scheduleAction}
            title={scheduled ? "Reschedule follow-up" : "Schedule follow-up"}
            aria-label={(scheduled ? "Reschedule follow-up for " : "Schedule follow-up for ") + name}
            onClick={() => reminders.edit({id:session.id, name, through:time, row:scheduled})}>
            <CalendarClock size={16} aria-hidden />
          </Button>}
          {canComplete && <Button variant="outline" size="chip" disabled={busy}
            aria-label={`Mark follow-up for ${session.customer_name || session.title} as done for the team`}
            title="Clear this suggestion. Scheduled reminders remain separate."
            onClick={() => complete(session.id, time)}>Done</Button>}
        </li>;
      })}
    </ul> : <p className={styles.lowerEmpty}>No follow-ups suggested. Open a recent session or start a new one.</p>}
    <Pagination
      label="Suggested follow-ups"
      offset={start}
      pageSize={pageSize}
      total={filtered.length}
      onPageChange={setOffset}
      className="border-t border-hairline px-(--vizora-card-padding) py-3"
      summary={<span>{start + 1}–{Math.min(start + pageSize, filtered.length)} of {filtered.length}</span>}
    />
  </Card>;
}
