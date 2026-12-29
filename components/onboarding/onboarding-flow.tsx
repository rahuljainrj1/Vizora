"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Check, FileText, PackagePlus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FirstSelection } from "./first-selection";
import type { FirstProduct } from "@/lib/onboarding/first-selection";
import { ShowroomProfileStep } from "./showroom-profile-step";
import { TeamInvitationStep } from "./team-invitation-step";
import { ProductFormDialog, type ProductFormPayload } from "@/components/products/product-form-dialog";
import { ProductPhotoUploadError, saveProductEntry } from "@/lib/product-editor";
import { useInvalidateWorkspaceQueries } from "@/lib/queries";
import { workspaceFetch } from "@/lib/client-api";
import { setupSteps, type Onboarding, type SetupFacts, type SetupStep, type StepState } from "@/lib/onboarding/model";
import type { Invitation } from "@/lib/onboarding/invitations";
import type { Vendor } from "@/lib/types";

const steps = {
  profile: {
    label: "Your showroom",
    guidance: "Set your business identity",
    title: "Check your showroom name.",
    description: "Customers will see this name when they open your link. You can add a logo and contact details later.",
  },
  catalogue: {
    label: "Organise your catalogue",
    guidance: "Import or add your products",
    title: "Bring your products into Vizora.",
    description: "Start with one product. You can share it with a customer before setting up your team or importing a full catalogue.",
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
  return <Card className="bg-surface-card"><aside className="p-(--vizora-card-padding)">
    <div className="mb-4 flex items-center gap-2 text-reading font-semibold tracking-tight text-[var(--brand-wordmark)] desktop:mb-8">
      <Image src="/brand/vizora-app-icon.svg" alt="" width={28} height={28} /> Vizora
    </div>
    <h1 className="max-w-[15ch] text-h1 font-semibold tracking-[-0.045em]">Let’s set up your showroom.</h1>
    <p className="mt-2 max-w-[32ch] text-detail leading-relaxed text-body">A few steps to prepare your product catalogue and start creating customer selections.</p>
    <div className="mt-4 grid gap-2 desktop:mt-8">
      <div className="flex items-center justify-between gap-2 text-caption font-medium text-body">
        <span>Setup progress</span><span>{completed > 0 ? `${completed} of ${setupSteps.length} complete` : "No steps completed"}</span>
      </div>
      <div role="progressbar" aria-label="Setup steps addressed" aria-valuemin={0} aria-valuemax={setupSteps.length} aria-valuenow={resolved}
        className="h-1.5 overflow-hidden rounded-full bg-hairline">
        <div className="h-full rounded-full bg-accent" style={{ width: `${resolved / setupSteps.length * 100}%` }} />
      </div>
    </div>
    <nav aria-label="Showroom setup" className="mt-3 desktop:mt-6">
      <ol className="grid gap-1 min-[481px]:grid-cols-2 desktop:grid-cols-1">
        {setupSteps.map((key, index) => {
          const status = state.steps[key].status;
          const current = step === key;
          const locked = key !== "profile" && state.steps.profile.status !== "completed";
          const content = <>
            <span className={`grid size-8 shrink-0 place-items-center rounded-full border text-caption font-semibold ${status === "completed" ? "border-success/20 bg-success-soft text-success" : current ? "border-accent bg-surface-soft text-accent" : "border-hairline bg-surface-elevated text-muted"}`}>
              {status === "completed" ? <Check size={15} aria-hidden /> : index + 1}
            </span>
            <span className="min-w-0">
              <span className="block text-detail font-semibold leading-tight">{steps[key].label}</span>
              <span className={status === "skipped" ? "mt-1 block text-caption text-muted" : "sr-only min-[481px]:not-sr-only min-[481px]:mt-1 min-[481px]:block text-caption leading-tight text-muted"}>{status === "skipped" ? "Skipped" : steps[key].guidance}</span>
              {status === "completed" && <span className="sr-only">Completed</span>}
            </span>
          </>;
          const className = `flex min-h-11 items-center gap-3 rounded-control border px-3 py-1 min-[481px]:py-2 ${current ? "border-hairline bg-surface-elevated text-ink" : locked ? "border-transparent text-muted" : "border-transparent text-body hover:bg-surface-elevated"}`;
          return <li key={key}>
            {locked ? <span aria-disabled="true" className={className}>{content}</span> :
              <Link aria-current={current ? "step" : undefined} href={setupHref(key)} className={className}>{content}</Link>}
          </li>;
        })}
      </ol>
    </nav>
  </aside></Card>;
}

export function OnboardingFlow({ state, step, vendor, facts, invitations, categories, recent }: {
  state: Onboarding;
  step: SetupStep;
  vendor: Vendor;
  facts: SetupFacts;
  invitations: Invitation[];
  recent: FirstProduct[];
  categories: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(facts.invitationsSent > 0);
  const [adding, setAdding] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [productError, setProductError] = useState("");
  const [partialId, setPartialId] = useState<string>();
  const [added, setAdded] = useState<FirstProduct[]>([]);
  const [publishing, setPublishing] = useState(false);
  const hasChoices = added.length > 0 || recent.length > 0;
  function openProduct() {
    setPartialId(undefined);
    setProductError("");
    setAdding(true);
  }
  const [created, setCreated] = useState<{ count: number; name: string }>();
  const invalidate = useInvalidateWorkspaceQueries();
  const activeProducts = Math.max(facts.activeProducts, created?.count ?? 0);

  async function addProduct(payload: ProductFormPayload, files: File[]) {
    setSavingProduct(true);
    setProductError("");
    try {
      const product = await saveProductEntry(payload, files, partialId);
      setAdded(previous => [product, ...previous.filter(item => item.id !== product.id)]);
      setCreated({ count: activeProducts + 1, name: product.name });
      setAdding(false);
      void invalidate();
      if (payload.newCategoryName) router.refresh();
    } catch (problem) {
      if (problem instanceof ProductPhotoUploadError) setPartialId(problem.product.id);
      setProductError(problem instanceof Error ? problem.message : "Couldn’t save the product. Try again.");
    } finally {
      setSavingProduct(false);
    }
  }

  const index = setupSteps.indexOf(step);
  const copy = steps[step];

  async function save(body: object, href?: string, openDemo = false) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const updated = await workspaceFetch<Onboarding>(vendor.id, "/api/onboarding", {
        method: "PATCH", signal: AbortSignal.timeout(15_000), headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      if (openDemo) {
        window.location.assign("/demo/selection?onboarding=1");
      } else {
        router.push(href ?? setupHref(updated.current));
      }
    } catch (problem) {
      setError(problem instanceof DOMException && problem.name === "TimeoutError"
        ? "Saving setup took too long. Refresh to check your progress or try again."
        : problem instanceof Error ? problem.message : "Couldn’t save setup. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const optionalActions = (label: string, skip: string, eligible: boolean) => (
    <div className="flex flex-wrap items-center gap-3 border-t border-hairline pt-5">
      {eligible && <Button variant={step === "catalogue" ? "outline" : "ink"} disabled={publishing} loading={busy} onClick={() => void save({ action: "complete", step }, setupHref(setupSteps[index + 1]))}>{label}</Button>}
      {(!eligible || step !== "catalogue") && <Button variant="outline" disabled={busy || publishing} onClick={() => void save({ action: "skip", step }, setupHref(setupSteps[index + 1]))}>{skip}</Button>}
      <Button variant="ghost" asChild><Link href="/sessions">Save and exit</Link></Button>
    </div>
  );

  return <div className="vizora-page vizora-density-comfortable vizora-dashboard-page grid-cols-1 items-start desktop:grid-cols-(--vizora-dashboard-sidebar-first)">
      <Progress state={state} step={step} />
      <Card className="min-w-0">
      <section aria-labelledby="setup-heading" className="grid min-w-0 gap-(--vizora-section-gap) p-(--vizora-card-padding)">
          <header className="grid gap-2">
            <div className="flex min-h-7 items-center justify-between gap-3">
              <p className="text-caption font-medium text-muted">Step {index + 1} of {setupSteps.length}</p>
              {index > 0 && <Link className="inline-flex min-h-8 items-center gap-1.5 text-caption font-medium text-body hover:text-accent" href={setupHref(setupSteps[index - 1])}><ArrowLeft size={14} aria-hidden /> Back</Link>}
            </div>
            <h2 id="setup-heading" className="text-h2 font-semibold tracking-tight">{copy.title}</h2>
            <p className="max-w-[60ch] text-detail leading-relaxed text-body">{step === "catalogue" && hasChoices ? "Use your recent products to make a customer link, or open the full catalogue for more options." : copy.description}</p>
          </header>
          {error && <div role="alert" className="rounded-control border border-danger/20 bg-danger-soft p-3 text-detail text-danger">{error}</div>}
          {step === "profile" && <ShowroomProfileStep startingSpace={state.startingSpace} vendor={vendor} busy={busy} onSave={(profile, exit) =>
            save({ action: "profile", profile }, exit ? "/sessions" : setupHref("catalogue"))} />}
          {step === "catalogue" && <>
            {hasChoices ? <FirstSelection vendorId={vendor.id} added={added} recent={recent}
              busy={publishing || busy} setBusy={setPublishing} onAdd={openProduct} /> : (
            <div className="vizora-form-grid">
              <Card className="grid min-w-0 grid-rows-[auto_1fr_auto] gap-3 p-(--vizora-card-padding)">
                <PackagePlus size={21} className="text-accent" aria-hidden />
                <div><h3 className="font-semibold">Add your first sample</h3><p className="mt-1 text-detail leading-relaxed text-body">Only the product name and SKU are required. A photo helps customers recognise the sample.</p></div>
                <Button variant="ink" disabled={busy} onClick={openProduct}>Add a product <ArrowRight size={15} aria-hidden /></Button>
              </Card>
              <Card className="grid min-w-0 grid-rows-[auto_1fr_auto] gap-3 p-(--vizora-card-padding)">
                <FileText size={21} className="text-accent" aria-hidden />
                <div><h3 className="font-semibold">Upload a PDF</h3><p className="mt-1 text-detail leading-relaxed text-body">Import a supplier catalogue, correct extracted details and publish the products you approve.</p></div>
                <Button variant="outline" className="whitespace-normal" asChild>
                  <Link href="/catalogue?tab=documents&setup=1&upload=1">Upload catalogue <ArrowRight size={15} aria-hidden /></Link>
                </Button>
              </Card>
            </div>)}
                {adding && <ProductFormDialog open product={null} busy={savingProduct} error={productError}
                  categories={categories} onSubmit={addProduct}
                  onOpenChange={open => {
                    if (!open && partialId) {
                      void invalidate();
                      router.refresh();
                    }
                    setAdding(open);
                  }} />}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-hairline bg-surface-card px-4 py-3 text-detail text-body">
              <p role="status" className="min-w-0 [overflow-wrap:anywhere]">
                {created && <strong>{created.name} added. </strong>}
                {activeProducts ? `${activeProducts} active ${activeProducts === 1 ? "product" : "products"}` : "No active products yet"}
              </p>
              {hasChoices && <Link className="font-semibold text-accent" href="/catalogue?tab=documents&setup=1&upload=1">Upload catalogue</Link>}
              <Link className="font-semibold text-accent underline-offset-4 hover:underline" href="/catalogue?tab=review&setup=1">Review imports</Link>
            </div>
            {optionalActions("Continue to team setup", "Skip for now", activeProducts > 0)}
          </>}
          {step === "team" && <>
            <TeamInvitationStep vendorId={vendor.id} initialInvitations={invitations} onSent={setSent} />
            {optionalActions("Continue", "I’ll do this later", sent)}
          </>}
          {step === "demo" && <>
            <div className="grid gap-3 rounded-panel border border-hairline bg-surface-card p-4 sm:p-5">
              <Badge variant="outline" className="w-fit">Sample data</Badge>
              <h3 className="font-semibold">A kitchen finishes selection</h3>
              <ol className="grid list-decimal gap-1.5 ps-5 text-detail leading-relaxed text-body">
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
              {setupSteps.slice(0, -1).map(key => <div key={key} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-detail">
                <dt><Link href={setupHref(key)} className="font-medium underline-offset-4 hover:underline">{steps[key].label}</Link>
                  {key === "catalogue" && facts.activeProducts > 0 && <span className="mt-0.5 block text-caption text-muted">{facts.activeProducts} active</span>}
                  {key === "team" && facts.invitationsSent > 0 && <span className="mt-0.5 block text-caption text-muted">{facts.invitationsSent} sent or accepted</span>}
                </dt>
                <dd><Badge variant={state.steps[key].status === "completed" ? "success" : "default"}>{statusLabels[state.steps[key].status]}</Badge></dd>
              </div>)}
            </dl>
            <div className="flex flex-wrap gap-3 border-t border-hairline pt-5">
              <Button variant="ink" loading={busy} onClick={() => void save({ action: "finish" }, "/dashboard")}>Open my dashboard <ArrowRight size={15} aria-hidden /></Button>
              <Button variant="outline" disabled={busy} onClick={() => void save({ action: "finish" }, "/sessions?create=1")}>Add my first customer</Button>
            </div>
          </>}
      </section>
    </Card>
  </div>;
}
