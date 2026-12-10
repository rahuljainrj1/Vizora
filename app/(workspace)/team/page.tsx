import Link from "next/link";
import { ArrowUpRight, UserPlus } from "lucide-react";
import { WorkspacePage } from "@/components/app/workspace-page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { readAll } from "@/lib/supabase/read-all";
import { requireVendorPage } from "@/lib/supabase/auth";

type AssignedSession = { id: string; assigned_salesperson: string | null; status: string; updated_at: string };
const btnBase = "inline-flex h-[34px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[30px] px-3.5 text-[12.5px] font-medium transition-[background-color,border-color] duration-150 motion-reduce:transition-none disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-3.5";
const btnSecondary = `${btnBase} border border-[var(--border-input)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-chip)]`;

// TODO: the invite route does not exist in the code I was given. Point this at your real one.
const inviteHref = "/team/invite";
const columns = ["Member", "Role", "Active Sessions", "Showroom", "Status"];
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase()).join("");

export default async function TeamPage() {
  const { client, vendor } = await requireVendorPage();
  const sessions = await readAll<AssignedSession>((from, to) => client.from("sessions")
    .select("id,assigned_salesperson,status,updated_at").eq("vendor_id", vendor.id)
    .not("assigned_salesperson", "is", null).order("assigned_salesperson").range(from, to));
  const team = new Map<string, { active: number }>();
  for (const session of sessions) {
    const name = session.assigned_salesperson?.trim();
    if (!name) continue;
    const row = team.get(name) ?? { active: 0 };
    if (session.status === "active") row.active++;
    team.set(name, row);
  }
  const members = [...team.entries()].sort(([a], [b]) => a.localeCompare(b));

  return (
    <WorkspacePage title="Team">
      <div className="mx-auto grid w-full max-w-[100rem] gap-4 px-4 py-6 md:px-7 lg:gap-5 lg:px-8">
        <header className="flex flex-wrap items-end justify-between gap-3">
         
          <div>
        <h2 className="text-xl leading-[1.25] font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">Team</h2>
        <p className="mt-0.5 text-[12.5px] text-[var(--ink-secondary)]">Showroom consultants and active permissions.</p>
      </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link className={btnSecondary} href={inviteHref}><UserPlus size={14} aria-hidden="true" /> Invite members</Link>
          </div>
        </header>

        <Card className="overflow-hidden">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                <thead className="bg-surface-card text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">
                  <tr>{columns.map(column => <th key={column} scope="col" className="px-4 py-3 sm:px-5">{column}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {members.map(([name, stats]) => <tr key={name} className="hover:bg-surface-card">
                    <td className="px-4 py-3.5 sm:px-5">
                      <div className="flex items-center gap-3">
                        <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-surface-card text-[11px] font-semibold text-muted ring-1 ring-hairline">{initials(name)}</span>
                        <span className="min-w-0 truncate font-semibold">{name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 sm:px-5"><Badge variant="outline">Salesperson</Badge></td>
                    <td className="px-4 py-3.5 tabular-nums sm:px-5">{stats.active}</td>
                    <td className="px-4 py-3.5 text-muted sm:px-5">{''}</td>
                    <td className="px-4 py-3.5 sm:px-5"><Badge variant={stats.active > 0 ? "accent" : "outline"}>{stats.active > 0 ? "Active" : "Idle"}</Badge></td>
                  </tr>)}
                  {!members.length && <tr><td colSpan={columns.length} className="px-5 py-12 text-center">
                    <p className="text-sm font-medium text-ink">No team members yet</p>
                    <p className="mt-1 text-xs text-muted">Invite your showroom staff so sessions can be assigned to them.</p>
                    <Button asChild size="sm" className="mt-4"><Link href={inviteHref}><UserPlus size={14} aria-hidden="true" /> Invite members</Link></Button>
                  </td></tr>}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </WorkspacePage>
  );
}