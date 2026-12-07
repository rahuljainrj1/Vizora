import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { WorkspacePage } from "@/components/app/workspace-page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { readAll } from "@/lib/supabase/read-all";
import { requireVendorPage } from "@/lib/supabase/auth";

type AssignedSession = { id: string; assigned_salesperson: string | null; status: string; updated_at: string };

export default async function TeamPage() {
  const { client, vendor } = await requireVendorPage();
  const sessions = await readAll<AssignedSession>((from, to) => client.from("sessions")
    .select("id,assigned_salesperson,status,updated_at").eq("vendor_id", vendor.id)
    .not("assigned_salesperson", "is", null).order("assigned_salesperson").range(from, to));
  const team = new Map<string, { active: number; total: number; updated: string }>();
  for (const session of sessions) {
    const name = session.assigned_salesperson?.trim();
    if (!name) continue;
    const row = team.get(name) ?? { active: 0, total: 0, updated: session.updated_at };
    row.total++;
    if (session.status === "active") row.active++;
    if (Date.parse(session.updated_at) > Date.parse(row.updated)) row.updated = session.updated_at;
    team.set(name, row);
  }
  const members = [...team.entries()].sort(([a], [b]) => a.localeCompare(b));

  return (
    <WorkspacePage title="Team">
      <div className="mx-auto grid w-full max-w-[100rem] gap-4 px-4 py-6 md:px-7 lg:gap-5 lg:px-8">
        <header className="flex flex-wrap items-end justify-between gap-3"><div><p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">Administration</p><h1 className="text-xl font-semibold tracking-tight">Team</h1><p className="mt-1 text-sm text-muted">Showroom staff assigned to customer sessions.</p></div><Button asChild variant="outline"><Link href="/sessions">View sessions <ArrowUpRight size={14} aria-hidden="true"/></Link></Button></header>
        <Card className="overflow-hidden">
          <CardHeader className="border-b border-hairline p-4 sm:px-5 sm:py-3"><CardTitle className="text-sm">Assigned salespeople <span className="ml-1 text-xs font-normal text-muted">{members.length}</span></CardTitle></CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto"><table className="w-full min-w-[620px] border-collapse text-left text-xs">
              <thead className="bg-surface-card text-[10px] font-semibold uppercase tracking-[0.1em] text-muted"><tr>{["Team member", "Role", "Active sessions", "Total sessions", "Last session update"].map(column => <th key={column} scope="col" className="px-4 py-3 sm:px-5">{column}</th>)}</tr></thead>
              <tbody className="divide-y divide-hairline">
                {members.map(([name, stats]) => <tr key={name} className="hover:bg-surface-card"><td className="px-4 py-3.5 font-semibold sm:px-5">{name}</td><td className="px-4 py-3.5"><Badge variant="outline">Assigned salesperson</Badge></td><td className="px-4 py-3.5 tabular-nums">{stats.active}</td><td className="px-4 py-3.5 tabular-nums">{stats.total}</td><td className="px-4 py-3.5 text-muted"><time dateTime={stats.updated}>{new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date(stats.updated))}</time></td></tr>)}
                {!members.length && <tr><td colSpan={5} className="px-5 py-12 text-center"><p className="text-sm font-medium text-ink">No assigned salespeople yet</p><p className="mt-1 text-xs text-muted">A team member will appear here when assigned to a customer session.</p><Button asChild variant="outline" size="sm" className="mt-4"><Link href="/sessions/create">Create a session</Link></Button></td></tr>}
              </tbody>
            </table></div>
          </CardContent>
        </Card>
      </div>
    </WorkspacePage>
  );
}
