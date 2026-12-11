import Link from "next/link";
import { ArrowRight, Settings, UsersRound } from "lucide-react";
import { WorkspacePage } from "@/components/app/workspace-page";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function AdministrationPage() {
  return (
    <WorkspacePage title="Administration">
      <div className="mx-auto grid w-full max-w-[100rem] gap-4 px-4 py-6 md:px-7 lg:px-8">
        <header><p className="mb-1 text-caption font-semibold uppercase tracking-[0.14em] text-accent">Workspace</p><h1 className="text-h1 font-semibold tracking-tight">Administration</h1><p className="mt-1 text-detail text-muted">Manage showroom access and business details.</p></header>
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="transition-colors hover:border-hairline-strong"><Link href="/team" className="block rounded-panel focus-visible:outline-2 focus-visible:outline-accent"><CardHeader className="grid grid-cols-[auto_1fr_auto] items-center gap-4 p-5"><span className="grid size-10 place-items-center rounded-control bg-surface-elevated"><UsersRound size={19} aria-hidden="true"/></span><span><CardTitle className="text-detail">Team</CardTitle><CardDescription className="mt-1">View staff linked to customer sessions.</CardDescription></span><ArrowRight size={17} className="text-muted" aria-hidden="true"/></CardHeader></Link></Card>
          <Card className="transition-colors hover:border-hairline-strong"><Link href="/settings" className="block rounded-panel focus-visible:outline-2 focus-visible:outline-accent"><CardHeader className="grid grid-cols-[auto_1fr_auto] items-center gap-4 p-5"><span className="grid size-10 place-items-center rounded-control bg-surface-elevated"><Settings size={19} aria-hidden="true"/></span><span><CardTitle className="text-detail">Showroom settings</CardTitle><CardDescription className="mt-1">Edit your business profile, contact details, and branding.</CardDescription></span><ArrowRight size={17} className="text-muted" aria-hidden="true"/></CardHeader></Link></Card>
        </div>
      </div>
    </WorkspacePage>
  );
}
