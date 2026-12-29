"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CalendarClock } from "lucide-react";
import { useWorkspaceScope } from "./query-provider";
import { useCopyToClipboard, useToast } from "./toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ApiError, workspaceFetch } from "@/lib/client-api";
import { queryKeys } from "@/lib/queries";
import { localInput, reminderGroup, reminderHref, reminderPreset, type Reminder } from "@/lib/follow-ups";

import { followUpMessage, whatsappDraft, whatsappNumber, type FollowUpTarget } from "@/lib/follow-up-message";
import { actionHref } from "@/lib/sales-action";


const path = "/api/sessions/follow-ups";
const feedKey = queryKeys.reminders;
type Target = { id: string; name: string; through?: string; row?: Reminder };
type Feed = {
  rows: Reminder[];
  now: Date;
  enabled: boolean;
  failed: boolean;
  retryFeed: () => void;
  refreshing: boolean;
  compose: (target: FollowUpTarget) => void;
  edit: (target: Target) => void;
};
const Context = createContext<Feed | null>(null);
export function useReminders() {
  const feed = useContext(Context);
  if (!feed) throw new Error("Missing reminder provider");
  return feed;
}

export function dueLabel(row: Reminder) {
  return new Date(row.due_at).toLocaleString("en-IN", {day:"numeric",month:"short",hour:"numeric",minute:"2-digit"});
}

export function ReminderProvider({ children }: { children: ReactNode }) {
  const scope = useWorkspaceScope();
  const { pushToast } = useToast();
  const [draft, compose] = useState<FollowUpTarget | null>(null);
  const [target, edit] = useState<Target | null>(null);
  const notified = useRef(new Set<string>());
  const query = useQuery({
    queryKey: feedKey,
    queryFn: ({signal}) => workspaceFetch<Reminder[]>(scope, path, {signal, cache:"no-store"}),
    refetchInterval: state => state.state.error instanceof ApiError && state.state.error.status === 501 ? false : 60000,
    refetchOnWindowFocus: "always",
    retry: (count, error) => count < 1 && (error instanceof TypeError ||
      (error instanceof ApiError && [429, 502, 503, 504].includes(error.status))),
  });
  const unavailable = query.error instanceof ApiError && query.error.status === 501;
  const rows = query.data ?? [];
  useEffect(() => {
    if (!query.data || query.isError) return;
    const due = query.data.filter(row => Date.parse(row.due_at) <= query.dataUpdatedAt);
    const fresh = due.filter(row => !notified.current.has(row.id + ":" + row.version));
    if (!fresh.length) return;
    for (const row of fresh) notified.current.add(row.id + ":" + row.version);
    pushToast({
      title: due.length === 1 ? "Follow-up due" : due.length + " follow-ups due",
      description: due.length === 1 ? due[0].sessions.customer_name || due[0].sessions.title : "Review overdue customer follow-ups.",
      action: { href: "/dashboard#scheduled", label: "View follow-ups" }, duration: 8000,
    });
  }, [query.data, query.dataUpdatedAt, query.isError, pushToast]);

  return <Context.Provider value={{rows, now:new Date(query.dataUpdatedAt), enabled:!!query.data && !query.isError,
    failed:query.isError && !unavailable, edit, compose,
    retryFeed: () => void query.refetch({ cancelRefetch: false }), refreshing: query.isFetching}}>
    {children}
    {draft && <FollowUpComposer target={draft} close={() => compose(null)} />}
    {target && <ReminderEditor target={target} close={() => edit(null)} />}
  </Context.Provider>;
}

type Change = {action:"schedule"; sessionId:string; due:string; note:string; through?:string; existing?:{id:string;version:number}}
  | {action:"done"|"cancelled"; sessionId:string; id:string; version:number};

function useChangeReminder() {
  const client = useQueryClient();
  const scope = useWorkspaceScope();
  const router = useRouter();
  const { pushToast } = useToast();
  const [busy, setBusy] = useState(false);
  async function change(input: Change) {
    setBusy(true);
    try {
      await workspaceFetch(scope, path, {method:"POST", headers:{"Content-Type":"application/json"},body:JSON.stringify(input)});
      await client.invalidateQueries({queryKey: feedKey});
      if (input.action === "schedule" && input.through) {
        void client.invalidateQueries({queryKey: queryKeys.sessions});
        router.refresh();
      }
      pushToast({tone:"success", title:input.action === "done" ? "Follow-up completed" :
        input.action === "cancelled" ? "Reminder cancelled" : "Follow-up scheduled"});
      return true;
    } catch (error) {
      void client.invalidateQueries({queryKey: feedKey});
      pushToast({tone:"error",title:error instanceof Error ? error.message : "Couldn’t update this reminder."});
      return false;
    } finally {
      setBusy(false);
    }
  }
  return {busy, change};
}

function ReminderEditor({ target, close }: { target: Target; close: () => void }) {
  const { row } = target;
  const [due, setDue] = useState(() => row && Date.parse(row.due_at) > Date.now() ?
    localInput(new Date(row.due_at)) : reminderPreset("tomorrow", new Date()));
  const [note, setNote] = useState(row?.note ?? "");
  const [error, setError] = useState("");
  const { busy, change } = useChangeReminder();
  async function save() {
    const date = new Date(due);
    if (!Number.isFinite(date.getTime()) || date.getTime() <= Date.now() || localInput(date) !== due) {
      setError("Choose a valid future date and time.");
      return;
    }
    const ok = await change({action:"schedule",sessionId:target.id,existing:row && {id:row.id,version:row.version},
      through:target.through,note,due:date.toISOString()});
    if (ok) close();
    else setError("Not saved. Reopen this reminder to check for team updates.");
  }
  return <Dialog open onOpenChange={next => { if (!next && !busy) close(); }}>
    <DialogContent className="max-h-[90dvh] max-w-md gap-4 p-(--vizora-card-padding)">
      <DialogHeader className="p-0 pb-3 pe-10">
        <DialogTitle>{row ? "Reschedule follow-up" : "Schedule follow-up"}</DialogTitle>
        <DialogDescription className="[overflow-wrap:anywhere]">{target.name} · Visible to your team</DialogDescription>
      </DialogHeader>
      <form className="grid min-w-0 gap-4" onSubmit={e => { e.preventDefault(); void save(); }}>
        <div className="flex flex-wrap gap-2">
          {(["hour","tomorrow","week"] as const).map((preset,index) =>
            <Button key={preset} type="button" variant="outline" size="chip" onClick={() => {
              setDue(reminderPreset(preset,new Date())); setError("");
            }}>{["In 1 hour","Tomorrow, 10 am","In 7 days"][index]}</Button>)}
        </div>
        <label className="grid min-w-0 gap-1 text-label">Date and time · {Intl.DateTimeFormat().resolvedOptions().timeZone}
          <Input type="datetime-local" required value={due} onChange={e => { setDue(e.target.value); setError(""); }} />
        </label>
        <label className="grid gap-1 text-label">Team note (optional)
          <Textarea maxLength={500} rows={3} value={note} placeholder="Ask which finish they prefer" onChange={e=>setNote(e.target.value)} />
        </label>
        <p className="text-caption text-body">{target.through && "Scheduling clears this suggestion for the team. "}In-app reminder only. {row?.estimate_id ? "A customer response or closed quote clears this reminder." : "No message will be sent to the customer."}</p>
        {error && <p role="alert" className="text-detail text-danger">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          {row && <Button type="button" variant="ghost" disabled={busy} onClick={async () => {
            if (await change({action:"cancelled",sessionId:target.id,id:row.id,version:row.version})) close();
          }}>Cancel reminder</Button>}
          <Button type="submit" loading={busy}>{row ? "Save follow-up" : "Schedule follow-up"}</Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>;
}

export function ReminderActions({ row }: {row: Reminder}) {
  const {edit} = useReminders();
  const {busy,change} = useChangeReminder();
  const name = row.sessions.customer_name || row.sessions.title;
  return <div className="flex flex-wrap items-center gap-2">
    <Button size="chip" variant="outline" disabled={busy} onClick={() => edit({id:row.session_id,name,row})}>Reschedule</Button>
    <Button size="chip" variant="ink" loading={busy} aria-label={"Complete follow-up for " + name}
      onClick={() => change({action:"done",sessionId:row.session_id,id:row.id,version:row.version})}>Done</Button>
  </div>;
}

export function ReminderRecovery() {
  const { retryFeed, refreshing } = useReminders();
  return <div role="alert" className="flex flex-wrap items-center gap-3 text-detail">
    <span className="text-danger">Couldn’t refresh scheduled follow-ups.</span>
    <Button type="button" variant="outline" size="compact" disabled={refreshing} onClick={retryFeed}>
      {refreshing ? "Retrying…" : "Try again"}
    </Button>
  </div>;
}

export function SessionReminder({ id, name }: {id:string; name:string}) {
  const {rows,enabled,edit,now,failed} = useReminders();
  const row = rows.find(item=>item.session_id===id);
  if (failed) return <ReminderRecovery />;
  if (!enabled) return null;
  return <section className="flex flex-wrap items-center justify-between gap-3 rounded-panel border border-hairline bg-surface-soft p-4">
    <div className="grid min-w-0 gap-1 text-detail [overflow-wrap:anywhere]">
      <strong>{row ? reminderGroup(row.due_at, now) + " · " + dueLabel(row) : "Next follow-up"}</strong>
      {row?.note && <p>{row.note}</p>}
    </div>
    {row ? <ReminderActions row={row} /> : <Button variant="outline" size="compact" onClick={() => edit({id,name})}>
      <CalendarClock size={15} aria-hidden />Schedule follow-up</Button>}
  </section>;
}

export function ReminderBell({ className }: {className:string}) {
  const {rows, now, failed, enabled} = useReminders();
  const overdue = rows.filter(row => reminderGroup(row.due_at, now)==="Overdue").length;
  return <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <Button variant="outline" size="icon" className={"relative " + className} aria-label={"Notifications · " + overdue + " overdue"}>
        <Bell size={16} aria-hidden />
        {overdue > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-danger px-1 text-micro text-white">{overdue}</span>}
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="w-72 max-w-[90vw]">
      <DropdownMenuLabel>Scheduled follow-ups</DropdownMenuLabel>
      {rows.slice(0,4).map(row=><DropdownMenuItem key={row.id} asChild>
        <Link className="grid gap-1" href={reminderHref(row)}>
          <strong className="truncate">{row.sessions.customer_name || row.sessions.title}</strong>
          <span className="text-caption">{reminderGroup(row.due_at,now)} · {dueLabel(row)}</span>
        </Link>
      </DropdownMenuItem>)}
      {!rows.length && <p className="p-2 text-detail text-body">{failed || !enabled ? "Reminders unavailable." : "No scheduled follow-ups."}</p>}
      <DropdownMenuItem asChild><Link href="/dashboard#scheduled">View dashboard</Link></DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>;
}

function FollowUpComposer({ target, close }: { target: FollowUpTarget; close: () => void }) {
  const { rows, enabled, edit } = useReminders();
  // Keep the version seen when opening the draft, even if another salesperson edits it.
  const [row] = useState(() => rows.find(item => item.session_id === target.id));
  const [message, setMessage] = useState(() => followUpMessage(target));
  const [phone, setPhone] = useState(target.customer_phone ?? "");
  const { busy, change } = useChangeReminder();
  const { copy } = useCopyToClipboard();
  const { id, title, action, through } = target;
  const name = target.customer_name || title;
  const number = whatsappNumber(phone);
  async function tomorrow() {
    const due = new Date(reminderPreset("tomorrow", new Date())).toISOString();
    if (await change({ action: "schedule", sessionId: id, due, through, note: row?.note ?? "",
      existing: row && { id: row.id, version: row.version } })) close();
  }
  return <Dialog open onOpenChange={open => { if (!open && !busy) close(); }}>
    <DialogContent className="max-h-[90dvh] gap-4 p-(--vizora-card-padding) [overflow-wrap:anywhere]">
      <DialogHeader className="p-0 pe-10">
        <DialogTitle>Follow up with {name}</DialogTitle>
        <DialogDescription>{[target.customer_name && title, action?.reason, row && dueLabel(row)].filter(Boolean).join(" · ") || "Review your message before sending."}</DialogDescription>
      </DialogHeader>
      {row?.note && <p className="text-detail text-body"><strong>Team reminder</strong> · {row.note}</p>}
      <label className="grid gap-1 text-label">WhatsApp number
        <Input type="tel" placeholder="+ country code and number" value={phone} onChange={e => setPhone(e.target.value)} />
        <span className="text-caption text-body">{number ? "This number is for this message only." : "Include the country code with + or choose a contact in WhatsApp."}</span>
      </label>
      <label className="grid gap-1 text-label">Message
        <Textarea rows={4} value={message} onChange={e => setMessage(e.target.value)} />
      </label>
      <div className="flex flex-wrap gap-2">
        {message.trim() ? <Button asChild><a target="_blank" rel="noreferrer" href={whatsappDraft(phone, message)}>
          {number ? "Open WhatsApp" : "Choose WhatsApp contact"}
        </a></Button> : <Button disabled>Open WhatsApp</Button>}
        <Button variant="outline" disabled={!message.trim()} onClick={() => void copy(message.trim(), id, "Message copied")}>Copy message</Button>
      </div>
      <p className="text-caption text-body">Send in WhatsApp, then return here to update the follow-up.</p>
      <div className="flex flex-wrap gap-2 border-t border-hairline pt-3">
        <Button asChild variant="outline"><Link onClick={close} href={action?.tab === "estimates" ? actionHref(id, action)
          : row?.estimate_id ? reminderHref(row) : actionHref(id, { tab: "estimates" })}>
          {action?.tab === "estimates" ? action.label : "Open estimates"}
        </Link></Button>
        {enabled && <>
          <Button variant="outline" disabled={busy} onClick={tomorrow}>Remind tomorrow, 10 am</Button>
          <Button variant="ghost" disabled={busy} onClick={() => { close(); edit({id, name, row, through}); }}>Choose time</Button>
          {row && <Button disabled={busy} onClick={async () => {
            if (await change({ action: "done", sessionId: id, id: row.id, version: row.version })) close();
          }}>Mark done</Button>}
        </>}
      </div>
    </DialogContent>
  </Dialog>;
}
