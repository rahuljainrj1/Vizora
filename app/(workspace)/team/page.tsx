import { Table, TableCell } from "@/components/ui/table";
import Link from "next/link";
import { UserPlus } from "lucide-react";
import { WorkspacePage } from "@/components/app/workspace-page";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { readAll } from "@/lib/supabase/read-all";
import { requireVendorPage } from "@/lib/supabase/auth";

type AssignedSession = { id: string; assigned_salesperson: string | null; status: string; updated_at: string };
const btnSecondary = buttonVariants({ variant: "outline", size: "compact" });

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
      <div className="vizora-page grid gap-(--vizora-section-gap) py-6">
        <header className="flex flex-wrap items-end justify-between gap-3">
         
          <div>
        <h2 className="text-h1 font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">Team</h2>
        <p className="mt-0.5 text-caption text-[var(--ink-secondary)]">Showroom consultants and active permissions.</p>
      </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link className={btnSecondary} href={inviteHref}><UserPlus size={14} aria-hidden="true" /> Invite members</Link>
          </div>
        </header>

        <Card className="overflow-hidden">
          <CardContent className="p-0">
            <Table stackOnTouch aria-label="Showroom team" className="w-full desktop:min-w-[680px] border-collapse text-left text-caption">
                <thead className="bg-surface-card text-caption font-semibold uppercase tracking-[0.1em] text-muted">
                  <tr role="row">{columns.map(column => <th role="columnheader" key={column} scope="col" className="px-4 py-3 sm:px-5">{column}</th>)}</tr>
                </thead>
                <tbody role="rowgroup" className="divide-y divide-hairline">
                  {members.map(([name, stats]) => <tr role="row" key={name} className="hover:bg-surface-card">
                    <TableCell label="Member" className="px-4 py-3.5 sm:px-5">
                      <div className="flex items-center gap-3">
                        <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-surface-card text-caption font-semibold text-muted ring-1 ring-hairline">{initials(name)}</span>
                        <span className="min-w-0 truncate font-semibold">{name}</span>
                      </div>
                    </TableCell>
                    <TableCell label="Role" className="px-4 py-3.5 sm:px-5"><Badge variant="outline">Salesperson</Badge></TableCell>
                    <TableCell label="Active sessions" className="px-4 py-3.5 tabular-nums sm:px-5">{stats.active}</TableCell>
                    <TableCell label="Showroom" className="px-4 py-3.5 text-muted sm:px-5">{vendor.business_name}</TableCell>
                    <TableCell label="Status" className="px-4 py-3.5 sm:px-5"><Badge variant={stats.active > 0 ? "accent" : "outline"}>{stats.active > 0 ? "Active" : "Idle"}</Badge></TableCell>
                  </tr>)}
                  {!members.length && <tr role="row"><td role="cell" colSpan={columns.length} className="px-5 py-12 text-center">
                    <p className="text-detail font-medium text-ink">No team members yet</p>
                    <p className="mt-1 text-caption text-muted">Invite your showroom staff so sessions can be assigned to them.</p>
                    <Button asChild size="sm" className="mt-4"><Link href={inviteHref}><UserPlus size={14} aria-hidden="true" /> Invite members</Link></Button>
                  </td></tr>}
                </tbody>
              </Table>
          </CardContent>
        </Card>
      </div>
    </WorkspacePage>
  );
}