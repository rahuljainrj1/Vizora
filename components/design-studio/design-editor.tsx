"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { ArrowLeft, Columns2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { saveDesign, useDesigns } from "./design-storage";
import type { CatalogueReference } from "@/lib/product-assets/materials";
import { captureSelection } from "./material-snapshots";
import { CatalogueFinishes } from "./catalogue-finishes";
import {
  cameraPresets, cameraSchema, defaultFinishes, designSchema, finishFields, finishGroups, layouts,
  lightingPresets, lightingSchema, selectFinish, studioHref, type FinishField, type KitchenDesign,
} from "./designs";

const KitchenViewport = dynamic(() => import("./kitchen-viewport"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center bg-[#e3ddd2] text-sm text-ink" role="status">Loading 3D preview…</div>,
});

export function DesignEditor({ workspaceId, id }: { workspaceId: string; id: string }) {
  const { designs, loading, error } = useDesigns(workspaceId);
  const design = designs.find((item) => item.id === id);

  if (!loading && design) return <KitchenEditor initialDesign={design} workspaceId={workspaceId} />;

  return (
    <section className="grid min-h-[calc(100dvh-7rem)] place-content-center gap-4 bg-canvas p-6 text-center text-ink">
      <h1 className="text-2xl font-semibold">
        {loading ? "Loading design…" : "Design unavailable"}
      </h1>
      {!loading && (
        <p className="text-sm text-muted">
          {error ? "Browser storage couldn’t be read." : "This design isn’t saved in this browser."}
        </p>
      )}
      <Button asChild variant="outline" className="justify-self-center">
        <Link href={studioHref}>Back to Design Studio</Link>
      </Button>
    </section>
  );
}

function KitchenEditor({ initialDesign, workspaceId }: { initialDesign: KitchenDesign; workspaceId: string }) {
  const [design, setDesign] = useState(initialDesign);
  const [surface, setSurface] = useState<FinishField>("cabinet");
  const [showCatalogue, setShowCatalogue] = useState(true);
  const [reset, setReset] = useState(0);
  const [comparison, setComparison] = useState<KitchenDesign | null>(null);
  const [showOriginal, setShowOriginal] = useState(false);
  const [applying, setApplying] = useState(false);
  const applyingRequest = useRef<AbortController | null>(null);
  useEffect(() => () => applyingRequest.current?.abort(), []);
  const [feedback, setFeedback] = useState<{ message: string; error: boolean } | null>(null);

  function updateDesign(values: Partial<KitchenDesign>) {
    setDesign((current) => ({ ...current, ...values }));
    setFeedback(null);
  }

  async function applyCatalogue(reference: CatalogueReference) {
    if (applyingRequest.current) return;
    const controller = new AbortController();
    applyingRequest.current = controller;
    setApplying(true);
    setFeedback(null);
    try {
      const selection = await captureSelection(workspaceId, design.id, surface, reference, controller.signal);
      if (controller.signal.aborted) return;
      setDesign((current) => ({ ...current, catalogue: { ...current.catalogue, [surface]: selection } }));
      setShowOriginal(false);
    } catch (error) {
      if (!controller.signal.aborted) setFeedback({
        message: error instanceof Error ? error.message : "The catalogue finish could not be applied.",
        error: true,
      });
    } finally {
      applyingRequest.current = null;
      if (!controller.signal.aborted) setApplying(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (applyingRequest.current || showOriginal) return;
    const result = designSchema.safeParse(design);
    if (!result.success) {
      setFeedback({ message: result.error.issues[0].message, error: true });
      return;
    }

    try {
      saveDesign(workspaceId, result.data);
      setDesign(result.data);
      setFeedback({ message: "Saved in this browser.", error: false });
    } catch {
      setFeedback({ message: "The design couldn’t be saved. Check that browser storage is available.", error: true });
    }
  }

  return (
    <section className="flex min-h-[calc(100dvh-7rem)] flex-col bg-canvas text-ink lg:h-[calc(100dvh-7rem)]">
      <header className="sticky top-[calc(4rem+env(safe-area-inset-top))] z-10 flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-hairline bg-surface-soft px-4 py-3 sm:px-6">
        <div className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-2">
          <Button asChild variant="outline" size="sm">
            <Link href={studioHref}><ArrowLeft className="size-4" aria-hidden="true" /> Design Studio</Link>
          </Button>
          <h1 className="text-lg font-semibold tracking-tight">Kitchen editor</h1>
        </div>
        <Button form="kitchen-design" type="submit" disabled={applying || showOriginal}>Save design</Button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <section aria-label="Kitchen preview" className="relative flex min-w-0 flex-1 flex-col bg-[#e3ddd2]">
          <div className="relative min-h-[max(19rem,48dvh)] flex-1 lg:min-h-[24rem]">
            <KitchenViewport workspaceId={workspaceId} reset={reset} design={showOriginal && comparison
              ? { ...comparison, layout: design.layout, camera: design.camera, lighting: design.lighting } : design} />
            {comparison && <span className="absolute left-3 top-3 rounded-control bg-surface-soft px-2.5 py-1 text-xs">
              {showOriginal ? "Original finishes" : "Current finishes"}
            </span>}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 border-t border-hairline bg-surface-soft p-2.5 shadow-sm" aria-label="View controls" role="group">
            <Label htmlFor="kitchen-view" className="sr-only">Camera view</Label>
            <Select id="kitchen-view" className="h-8 w-auto min-w-36" value={design.camera} onChange={(event) => updateDesign({ camera: cameraSchema.parse(event.target.value) })}>
              {Object.entries(cameraPresets).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </Select>
            <Button title="Reset view" aria-label="Reset view" variant="outline" size="icon" className="size-8" onClick={() => {
              updateDesign({ camera: "main" });
              setReset((value) => value + 1);
            }}><RotateCcw className="size-4" aria-hidden="true" /></Button>
            <Label htmlFor="kitchen-lighting" className="sr-only">Lighting</Label>
            <Select id="kitchen-lighting" className="h-8 w-auto min-w-36" value={design.lighting} onChange={(event) => updateDesign({ lighting: lightingSchema.parse(event.target.value) })}>
              {Object.entries(lightingPresets).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </Select>
            <Button variant="outline" size="sm" aria-pressed={!!comparison} onClick={() => {
              setShowOriginal(false);
              setComparison(comparison ? null : design);
            }}>
              <Columns2 className="size-4" aria-hidden="true" /> Compare
            </Button>
            {comparison && <>
              <Button variant="outline" size="sm" onClick={() => setShowOriginal(!showOriginal)}>
                {showOriginal ? "View current finishes" : "View original finishes"}
              </Button>
              <Button variant="outline" size="sm" disabled={applying} onClick={() => {
                const { cabinet, worktop, backsplash, floor, wall, catalogue } = comparison;
                updateDesign({ cabinet, worktop, backsplash, floor, wall, catalogue });
                setShowOriginal(false);
                setComparison(null);
              }}>Restore original finishes</Button>
            </>}
          </div>
        </section>

        <form id="kitchen-design" onSubmit={save} className="flex shrink-0 flex-col gap-5 border-t border-hairline bg-surface-soft p-5 lg:w-80 lg:overflow-y-auto lg:border-l lg:border-t-0">
          <div className="grid gap-2">
            <Label htmlFor="kitchen-name">Design name</Label>
            <Input id="kitchen-name" required maxLength={80} value={design.name} onChange={(event) => updateDesign({ name: event.target.value })} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="kitchen-layout">Layout</Label>
            <Select id="kitchen-layout" value={design.layout} onChange={(event) => updateDesign({ layout: designSchema.shape.layout.parse(event.target.value) })}>
              {Object.entries(layouts).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </Select>
          </div>
          <div className="grid gap-3 border-t border-hairline pt-4">
            <div>
              <h2 className="text-sm font-semibold">Materials</h2>
            </div>
            <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Surface">
              {finishFields.map((field) => (
                <Button key={field} type="button" size="sm" variant={field === surface ? "default" : "outline"}
                  aria-pressed={field === surface} onClick={() => setSurface(field)}>
                  {finishGroups[field].label}
                </Button>
              ))}
            </div>
            <div className="flex gap-1.5" role="group" aria-label="Material source">
              <Button type="button" size="sm" variant="outline" aria-pressed={!showCatalogue} onClick={() => setShowCatalogue(false)}>Demo finishes</Button>
              <Button type="button" size="sm" variant="outline" aria-pressed={showCatalogue} onClick={() => setShowCatalogue(true)}>Catalogue</Button>
            </div>
            {showCatalogue ? (
              <CatalogueFinishes key={surface} surface={surface} selected={design.catalogue?.[surface]}
                pending={applying || showOriginal} onSelect={applyCatalogue} />
            ) : <fieldset disabled={applying || showOriginal} className="grid gap-1.5">
              <legend className="sr-only">{finishGroups[surface].label} finish</legend>
              {Object.entries(finishGroups[surface].finishes).map(([id, finish]) => (
                <label key={id} className="flex cursor-pointer items-center gap-2.5 rounded-control border border-hairline p-2 text-sm has-checked:border-accent has-checked:bg-accent-soft">
                  <input type="radio" name={surface} value={id} checked={!design.catalogue?.[surface] && design[surface] === id} onChange={() => {
                    setDesign((current) => selectFinish(current, surface, id));
                    setFeedback(null);
                  }} className="accent-accent" />
                  <span aria-hidden="true" className="size-11 shrink-0 rounded border border-black/10 bg-cover bg-center"
                    style={{
                      backgroundImage: `url("${finish.maps.albedo}")`,
                      backgroundColor: finish.tint,
                      backgroundBlendMode: finish.tint ? "multiply" : undefined,
                    }} />
                  <span className="grid gap-0.5">
                    <span className="font-medium">{finish.label}</span>
                    <span className="text-xs text-muted">{finish.category} · {finish.finish}</span>
                  </span>
                </label>
              ))}
            </fieldset>}
          </div>
          <section aria-label="Design selection summary" className="grid gap-2 border-t border-hairline pt-4">
            <h2 className="text-sm font-semibold">Selected finishes</h2>
            <dl className="grid gap-2 text-xs">
              {finishFields.map((field) => {
                const visibleDesign = showOriginal && comparison ? comparison : design;
                const selection = visibleDesign.catalogue?.[field];
                const snapshot = selection?.snapshot;
                const finishes = finishGroups[field].finishes as Record<string, { label: string }>;
                return (
                  <div key={field} className="grid gap-1">
                    <dt className="font-semibold">{finishGroups[field].label}</dt>
                    <dd className="flex items-center justify-between gap-2">
                      <span>{snapshot
                        ? [snapshot.name, snapshot.variant, `SKU ${snapshot.sku}`].filter(Boolean).join(" · ")
                        : selection ? `Saved product ${selection.productId}` : finishes[visibleDesign[field]].label}</span>
                      {selection && <Button type="button" size="sm" variant="outline" disabled={applying || showOriginal}
                        aria-label={`Clear ${finishGroups[field].label} selection`}
                        onClick={() => {
                          setDesign((current) => selectFinish(current, field, defaultFinishes[field]));
                          setFeedback(null);
                        }}>Clear</Button>}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </section>
          {applying && <p className="text-xs text-muted" role="status">Preparing catalogue finish…</p>}
          {feedback && (
            <p role={feedback.error ? "alert" : "status"} className={`text-sm ${feedback.error ? "text-danger" : "text-muted"}`}>
              {feedback.message}
            </p>
          )}
        </form>
      </div>
    </section>
  );
}
