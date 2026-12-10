"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Check, FileText, PackagePlus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ShowroomProfileStep } from "./showroom-profile-step";
import { TeamInvitationStep } from "./team-invitation-step";
import { workspaceFetch } from "@/lib/client-api";
import { setupSteps, type Onboarding, type SetupFacts, type SetupStep, type StepState } from "@/lib/onboarding/model";
import type { Invitation } from "@/lib/onboarding/invitations";
import type { Vendor } from "@/lib/types";

const steps = {
  profile: {
    label: "Your showroom",
    guidance: "Set your business identity",
    title: "Tell us about your showroom.",
    description: "Let’s create your business workspace.",
  },
  catalogue: {
    label: "Organise your catalogue",
    guidance: "Import or add your products",
    title: "Bring your products into Vizora.",
    description: "Your catalogue is the foundation of every customer selection.",
  },
  team: {
    label: "Set up your team",
    guidance: "Invite your sales team",
    title: "Bring your team on board.",
    description: "Give your sales team access to manage customer visits and selections.",
  },
  demo: {
    label: "Your first customer selection",
    guidance: "Try a sample customer visit",
    title: "See how Vizora works.",
    description: "Create a sample selection to understand the customer experience.",
  },
  finish: {
    label: "Ready to go",
    guidance: "Review your setup",
    title: "Your showroom workspace is ready.",
    description: "You’ve completed the essential setup. Vizora is ready to help you organise product selections and customer visits.",
  },
} satisfies Record<SetupStep, { label: string; guidance: string; title: string; description: string }>;

const statusLabels: Record<StepState, string> = {
  not_started: "Pending",
  in_progress: "In progress",
  completed: "Completed",
  skipped: "Skipped",
};
const setupHref = (step: SetupStep) => `/onboarding?step=${step}`;

function Progress({ state, step }: { state: Onboarding; step: SetupStep }) {
  const completed = setupSteps.filter(key => state.steps[key].status === "completed").length;
  const resolved = setupSteps.filter(key => ["completed", "skipped"].includes(state.steps[key].status)).length;
  return <Card className="bg-surface-card"><aside className="p-4 desktop:p-[18px]">
    <div className="mb-6 flex items-center gap-2.5 text-base font-semibold tracking-tight text-[var(--brand-wordmark)] desktop:mb-8">
      <Image src="/brand/vizora-app-icon.svg" alt="" width={28} height={28} /> Vizora
    </div>
    <h1 className="max-w-[15ch] text-[1.65rem] leading-[1.12] font-semibold tracking-[-0.045em] desktop:text-[2rem]">Let’s set up your showroom.</h1>
    <p className="mt-2.5 max-w-[32ch] text-sm leading-relaxed text-body">A few steps to prepare your product catalogue and start creating customer selections.</p>
    <div className="mt-6 grid gap-2.5 desktop:mt-8">
      <div className="flex items-center justify-between gap-2 text-xs font-medium text-body">
        <span>Setup progress</span><span>{completed > 0 ? `${completed} of ${setupSteps.length} complete` : "No steps completed"}</span>
      </div>
      <div role="progressbar" aria-label="Setup steps addressed" aria-valuemin={0} aria-valuemax={setupSteps.length} aria-valuenow={resolved}
        className="h-1.5 overflow-hidden rounded-full bg-hairline">
        <div className="h-full rounded-full bg-accent" style={{ width: `${resolved / setupSteps.length * 100}%` }} />
      </div>
    </div>
    <nav aria-label="Showroom setup" className="mt-5 desktop:mt-7">
      <ol className="grid gap-1 sm:grid-cols-2 desktop:grid-cols-1">
        {setupSteps.map((key, index) => {
          const status = state.steps[key].status;
          const current = step === key;
          const locked = key !== "profile" && state.steps.profile.status !== "completed";
          const content = <>
            <span className={`grid size-8 shrink-0 place-items-center rounded-full border text-xs font-semibold ${status === "completed" ? "border-success/20 bg-success-soft text-success" : current ? "border-accent bg-surface-soft text-accent" : "border-hairline bg-surface-elevated text-muted"}`}>
              {status === "completed" ? <Check size={15} aria-hidden /> : index + 1}
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold leading-tight">{steps[key].label}</span>
              <span className="mt-1 block text-xs leading-tight text-muted">{status === "skipped" ? "Skipped" : steps[key].guidance}</span>
              {status === "completed" && <span className="sr-only">Completed</span>}
            </span>
          </>;
          const className = `flex min-h-13 items-center gap-3 rounded-control border px-2.5 py-2 ${current ? "border-hairline bg-surface-elevated text-ink" : locked ? "border-transparent text-muted" : "border-transparent text-body hover:bg-surface-elevated"}`;
          return <li key={key}>
            {locked ? <span aria-disabled="true" className={className}>{content}</span> :
              <Link aria-current={current ? "step" : undefined} href={setupHref(key)} className={className}>{content}</Link>}
          </li>;
        })}
      </ol>
    </nav>
  </aside></Card>;
}

export function OnboardingFlow({ state, step, vendor, facts, invitations }: {
  state: Onboarding;
  step: SetupStep;
  vendor: Vendor;
  facts: SetupFacts;
  invitations: Invitation[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(facts.invitationsSent > 0);
  const index = setupSteps.indexOf(step);
  const copy = steps[step];

  async function save(body: object, href?: string, openDemo = false) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const updated = await workspaceFetch<Onboarding>(vendor.id, "/api/onboarding", {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      if (openDemo) {
        window.location.assign("/demo/selection?onboarding=1");
      } else {
        router.push(href ?? setupHref(updated.current));
        router.refresh();
      }
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Couldn’t save setup. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const optionalActions = (label: string, skip: string, eligible: boolean) => (
    <div className="flex flex-wrap items-center gap-3 border-t border-hairline pt-5">
      {eligible && <Button variant="ink" loading={busy} onClick={() => void save({ action: "complete", step }, setupHref(setupSteps[index + 1]))}>{label}</Button>}
      <Button variant="outline" disabled={busy} onClick={() => void save({ action: "skip", step }, setupHref(setupSteps[index + 1]))}>{skip}</Button>
      <Button variant="ghost" asChild><Link href="/sessions">Save and exit</Link></Button>
    </div>
  );

  return <div className="vizora-page vizora-dashboard-page grid-cols-1 items-start desktop:grid-cols-(--vizora-dashboard-sidebar-first)">
      <Progress state={state} step={step} />
      <Card className="min-w-0">
      <section aria-labelledby="setup-heading" className="grid min-w-0 gap-(--vizora-section-gap) p-4 desktop:p-[18px]">
          <header className="grid gap-2">
            <div className="flex min-h-7 items-center justify-between gap-3">
              <p className="text-xs font-medium text-muted">Step {index + 1} of {setupSteps.length}</p>
              {index > 0 && <Link className="inline-flex min-h-8 items-center gap-1.5 text-xs font-medium text-body hover:text-accent" href={setupHref(setupSteps[index - 1])}><ArrowLeft size={14} aria-hidden /> Back</Link>}
            </div>
            <h2 id="setup-heading" className="text-[1.75rem] leading-[1.15] font-semibold tracking-[-0.045em] sm:text-[2.1rem]">{copy.title}</h2>
            <p className="max-w-[60ch] text-sm leading-relaxed text-body">{copy.description}</p>
          </header>
          {error && <div role="alert" className="rounded-control border border-danger/20 bg-danger-soft p-3 text-sm text-danger">{error}</div>}
          {step === "profile" && <ShowroomProfileStep vendor={vendor} busy={busy} onSave={(profile, exit) =>
            save({ action: "profile", profile }, exit ? "/sessions" : setupHref("catalogue"))} />}
          {step === "catalogue" && <>
            <div className="vizora-form-grid">
              <Card className="grid min-w-0 grid-rows-[auto_1fr_auto] gap-3 p-4 desktop:p-[18px]">
                <FileText size={21} className="text-accent" aria-hidden />
                <div><h3 className="font-semibold">Upload a PDF</h3><p className="mt-1 text-sm leading-relaxed text-body">Import a supplier catalogue, correct extracted details and publish the products you approve.</p></div>
                <Button variant="outline" className="whitespace-normal" disabled={busy} onClick={() => void save({ action: "start", step }, "/catalogue?tab=documents&setup=1&upload=1")}>Upload catalogue <ArrowRight size={15} aria-hidden /></Button>
              </Card>
              <Card className="grid min-w-0 grid-rows-[auto_1fr_auto] gap-3 p-4 desktop:p-[18px]">
                <PackagePlus size={21} className="text-accent" aria-hidden />
                <div><h3 className="font-semibold">Add products manually</h3><p className="mt-1 text-sm leading-relaxed text-body">Add a product with its SKU, category, photos, material and finish.</p></div>
                <Button variant="outline" className="whitespace-normal" disabled={busy} onClick={() => void save({ action: "start", step }, "/products/manage?add=1&setup=1")}>Add a product <ArrowRight size={15} aria-hidden /></Button>
              </Card>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-hairline bg-surface-card px-4 py-3 text-sm text-body">
              <p>{facts.activeProducts ? `${facts.activeProducts} active ${facts.activeProducts === 1 ? "product" : "products"}` : "No active products yet"}</p>
              <Link className="font-semibold text-accent underline-offset-4 hover:underline" href="/catalogue?tab=review&setup=1">Review imports</Link>
            </div>
            {optionalActions("Continue to catalogue", "Skip for now", facts.activeProducts > 0)}
          </>}
          {step === "team" && <>
            <TeamInvitationStep vendorId={vendor.id} initialInvitations={invitations} onSent={setSent} />
            {optionalActions("Continue", "I’ll do this later", sent)}
          </>}
          {step === "demo" && <>
            <div className="grid gap-3 rounded-panel border border-hairline bg-surface-card p-4 sm:p-5">
              <Badge variant="outline" className="w-fit">Sample data</Badge>
              <h3 className="font-semibold">A kitchen finishes selection</h3>
              <ol className="grid list-decimal gap-1.5 ps-5 text-sm leading-relaxed text-body">
                <li>Browse the sample finishes and shortlist your favourites.</li>
                <li>Pick two or three products and open the comparison.</li>
                <li>Use Share to copy the sample link and open the customer preview.</li>
              </ol>
              <Button variant="outline" className="mt-1 w-fit" disabled={busy} onClick={() => void save({ action: "start", step }, undefined, true)}>Explore the experience <ArrowRight size={15} aria-hidden /></Button>
            </div>
            {optionalActions("Finish demonstration", "Skip demonstration", ["in_progress", "completed"].includes(state.steps.demo.status))}
          </>}
          {step === "finish" && <>
            <dl className="divide-y divide-hairline rounded-control border border-hairline">
              {setupSteps.slice(0, -1).map(key => <div key={key} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <dt><Link href={setupHref(key)} className="font-medium underline-offset-4 hover:underline">{steps[key].label}</Link>
                  {key === "catalogue" && facts.activeProducts > 0 && <span className="mt-0.5 block text-xs text-muted">{facts.activeProducts} active</span>}
                  {key === "team" && facts.invitationsSent > 0 && <span className="mt-0.5 block text-xs text-muted">{facts.invitationsSent} sent or accepted</span>}
                </dt>
                <dd><Badge variant={state.steps[key].status === "completed" ? "success" : "default"}>{statusLabels[state.steps[key].status]}</Badge></dd>
              </div>)}
            </dl>
            <div className="flex flex-wrap gap-3 border-t border-hairline pt-5">
              <Button variant="ink" loading={busy} onClick={() => void save({ action: "finish" }, "/dashboard")}>Open my dashboard <ArrowRight size={15} aria-hidden /></Button>
              <Button variant="outline" disabled={busy} onClick={() => void save({ action: "finish" }, "/sessions/create")}>Add my first customer</Button>
            </div>
          </>}
      </section>
    </Card>
  </div>;
}
