"use client";

import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import dynamic from "next/dynamic";
import { Columns2, RotateCcw } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { saveDesign, useDesigns } from "./design-storage";
import type { CatalogueReference } from "@/lib/product-assets/materials";
import { captureSelection } from "./material-snapshots";
import { CatalogueFinishes } from "./catalogue-finishes";
import {
  cameraPresets, cameraSchema, defaultFinishes, designSchema, finishFields, finishGroups, layouts, photoLayoutLabel,
  lightingPresets, lightingSchema, selectFinish, type FinishField, type KitchenDesign,
} from "./designs";

// Same Vizora tokens, buttons and chips as the Product Catalogue page.
// TODO: these are duplicated from the catalogue workspace. Move them into one shared module.
const vizoraTokens = {
  "--bg-page": "#f7f6f8",
  "--bg-surface": "#ffffff",
  "--bg-chip": "#f7f7f7",
  "--bg-action-chip": "#f8f8f8",
  "--bg-row-selected": "#fafafa",
  "--bg-avatar": "#f4f3f3",
  "--ink-primary": "#111111",
  "--ink-dashboard": "#151515",
  "--ink-secondary": "#777777",
  "--ink-muted": "#999999",
  "--border-card": "#e6e6e6",
  "--border-rule": "#eeeeee",
  "--border-input": "#dddddd",
  "--accent-tan": "#957053",
  "--accent-tan-hover": "#816046",
  "--status-lost-bg": "#fde8e8",
  "--status-lost-ink": "#b04a4a",
} as CSSProperties;

// CatalogueFinishes still reads the app-level tokens, so map them to the same palette.
const appTokens = {
  "--canvas": "#f7f6f8", "--surface-soft": "#ffffff", "--surface-card": "#fdfcfe",
  "--surface-elevated": "#f8f6f8", "--hairline": "#e6e6e6", "--hairline-strong": "#dddddd",
  "--ink": "#151515", "--body": "#55514f", "--body-strong": "#292522", "--muted": "#777777",
  "--on-primary": "#ffffff", "--accent": "#957053", "--accent-hover": "#816046",
  "--accent-soft": "#f5eee7", "--accent-border": "#dfcbb8", "--danger": "#b04a4a",
} as CSSProperties;
const pageTokens = { ...vizoraTokens, ...appTokens } as CSSProperties;

const btnBase = "inline-flex h-[34px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[30px] px-3.5 text-[12.5px] font-medium transition-[background-color,border-color] duration-150 motion-reduce:transition-none disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-3.5";
const btnAccent = `${btnBase} bg-[var(--accent-tan)] text-white hover:bg-[var(--accent-tan-hover)]`;
const btnSecondary = `${btnBase} border border-[var(--border-input)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-chip)]`;
const btnChip = "inline-flex h-7 items-center gap-1.5 rounded-lg border border-[var(--border-card)] bg-[var(--bg-action-chip)] px-2.5 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--border-input)] hover:bg-[var(--bg-chip)] disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-3.5";
const fieldPill = "h-[30px] rounded-[20px] border border-[var(--border-input)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--ink-primary)] outline-none placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-tan)] disabled:opacity-50";
const sectionLabel = "text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)]";
const fieldLabel = "text-xs font-medium text-[var(--ink-secondary)]";

function FilterPill({ active, onClick, disabled, children }: { active: boolean; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return <button type="button" aria-pressed={active} disabled={disabled} onClick={onClick}
    className={cn("rounded-[20px] border px-[11px] py-1 text-xs transition-colors duration-150 motion-reduce:transition-none disabled:pointer-events-none disabled:opacity-50",
      active ? "border-[var(--ink-primary)] bg-[var(--ink-primary)] text-white"
        : "border-[var(--border-card)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--border-input)] hover:text-[var(--ink-primary)]")}>{children}</button>;
}

const KitchenViewport = dynamic(() => import("./kitchen-viewport"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center bg-[#e3ddd2] text-sm text-[var(--ink-primary)]" role="status">Loading 3D preview…</div>,
});

export function DesignEditor({ workspaceId, id }: { workspaceId: string; id: string }) {
  const { designs, loading, error } = useDesigns(workspaceId);
  const design = designs.find((item) => item.id === id);

  if (!loading && design) return <KitchenEditor initialDesign={design} workspaceId={workspaceId} />;

  return (
    <section style={vizoraTokens} className="grid min-h-[calc(100dvh-3.5rem)] place-content-center gap-1.5 bg-[var(--bg-page)] p-6 text-center text-[var(--ink-dashboard)]">
      <h1 className="text-xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
        {loading ? "Loading design…" : "Design unavailable"}
      </h1>
      {!loading && (
        <p className="text-[12.5px] text-[var(--ink-secondary)]">
          {error ? "Browser storage couldn’t be read." : "This design isn’t saved in this browser."}
        </p>
      )}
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
      setDesign({ ...result.data, room: design.room });
      setFeedback({ message: "Saved in this browser.", error: false });
    } catch {
      setFeedback({ message: "The design couldn’t be saved. Check that browser storage is available.", error: true });
    }
  }

  return (
    <section style={pageTokens} className="flex min-h-[calc(100dvh-3.5rem)] flex-col bg-[var(--bg-page)] text-[13px] leading-[1.45] text-[var(--ink-dashboard)] sm:h-[calc(100dvh-3.5rem)]">
      <h1 className="sr-only">Kitchen editor</h1>
      <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
        <section aria-label="Kitchen preview" className="relative flex min-w-0 flex-1 flex-col bg-[#e3ddd2]">
          <div className="relative min-h-[max(19rem,48dvh)] flex-1 sm:min-h-0">
            <KitchenViewport workspaceId={workspaceId} reset={reset} design={showOriginal && comparison
              ? { ...comparison, layout: design.layout, room: design.room, camera: design.camera, lighting: design.lighting } : design} />
            {comparison && <span className="absolute left-3 top-3 inline-flex items-center rounded-3xl border border-[var(--border-card)] bg-[var(--bg-surface)] px-[9px] py-0.5 text-[11px] font-semibold text-[var(--ink-secondary)]">
              {showOriginal ? "Original finishes" : "Current finishes"}
            </span>}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 border-t border-[var(--border-card)] bg-[var(--bg-surface)] p-2.5" aria-label="View controls" role="group">
            <Label htmlFor="kitchen-view" className="sr-only">Camera view</Label>
            <Select id="kitchen-view" className={cn(fieldPill, "w-auto min-w-36")} value={design.camera} onChange={(event) => updateDesign({ camera: cameraSchema.parse(event.target.value) })}>
              {Object.entries(cameraPresets).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </Select>
            <button type="button" title="Reset view" aria-label="Reset view" className={cn(btnSecondary, "w-[34px] px-0")} onClick={() => {
              updateDesign({ camera: "main" });
              setReset((value) => value + 1);
            }}><RotateCcw aria-hidden="true" /></button>
            <Label htmlFor="kitchen-lighting" className="sr-only">Lighting</Label>
            <Select id="kitchen-lighting" className={cn(fieldPill, "w-auto min-w-36")} value={design.lighting} onChange={(event) => updateDesign({ lighting: lightingSchema.parse(event.target.value) })}>
              {Object.entries(lightingPresets).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </Select>
            <button type="button" className={cn(btnSecondary, comparison && "border-[var(--ink-primary)]")} aria-pressed={!!comparison} onClick={() => {
              setShowOriginal(false);
              setComparison(comparison ? null : design);
            }}>
              <Columns2 aria-hidden="true" /> Compare
            </button>
            {comparison && <>
              <button type="button" className={btnSecondary} onClick={() => setShowOriginal(!showOriginal)}>
                {showOriginal ? "View current finishes" : "View original finishes"}
              </button>
              <button type="button" className={btnSecondary} disabled={applying} onClick={() => {
                const { cabinet, worktop, backsplash, floor, wall, catalogue } = comparison;
                updateDesign({ cabinet, worktop, backsplash, floor, wall, catalogue });
                setShowOriginal(false);
                setComparison(null);
              }}>Restore original finishes</button>
            </>}
          </div>
        </section>

        <form id="kitchen-design" onSubmit={save} className="flex shrink-0 flex-col gap-5 border-t border-[var(--border-card)] bg-[var(--bg-surface)] p-5 sm:w-[min(40%,20rem)] sm:overflow-y-auto sm:border-l sm:border-t-0">
          <button type="submit" className={cn(btnAccent, "self-start")} disabled={applying || showOriginal}>Save design</button>
          <div className="grid gap-1.5">
            <Label htmlFor="kitchen-name" className={fieldLabel}>Design name</Label>
            <input id="kitchen-name" required maxLength={80} value={design.name} onChange={(event) => updateDesign({ name: event.target.value })}
              className={cn(fieldPill, "h-[34px] w-full text-[13px]")} />
          </div>
          {design.room ? <p className="text-xs text-[var(--ink-secondary)]">{photoLayoutLabel} · Approximate dimensions</p> : <div className="grid gap-1.5">
            <Label htmlFor="kitchen-layout" className={fieldLabel}>Layout</Label>
            <Select id="kitchen-layout" className={cn(fieldPill, "h-[34px] w-full text-[13px]")} value={design.layout} onChange={(event) => updateDesign({ layout: designSchema.shape.layout.parse(event.target.value) })}>
              {Object.entries(layouts).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </Select>
          </div>}
          <div className="grid gap-3 border-t border-[var(--border-rule)] pt-4">
            <h2 className={sectionLabel}>Materials</h2>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Surface">
              {finishFields.map((field) => (
                <FilterPill key={field} active={field === surface} onClick={() => setSurface(field)}>
                  {finishGroups[field].label}
                </FilterPill>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Material source">
              <FilterPill active={!showCatalogue} onClick={() => setShowCatalogue(false)}>Demo finishes</FilterPill>
              <FilterPill active={showCatalogue} onClick={() => setShowCatalogue(true)}>Catalogue</FilterPill>
            </div>
            {showCatalogue ? (
              <CatalogueFinishes key={surface} surface={surface} selected={design.catalogue?.[surface]}
                pending={applying || showOriginal} onSelect={applyCatalogue} />
            ) : <fieldset disabled={applying || showOriginal} className="grid gap-1.5">
              <legend className="sr-only">{finishGroups[surface].label} finish</legend>
              {Object.entries(finishGroups[surface].finishes).map(([id, finish]) => (
                <label key={id} className="flex cursor-pointer items-center gap-2.5 rounded-[12px] border border-[var(--border-card)] bg-[var(--bg-surface)] p-2 text-[13px] transition-colors hover:border-[var(--border-input)] motion-reduce:transition-none has-checked:border-[var(--accent-tan)] has-checked:ring-1 has-checked:ring-[var(--accent-tan)]">
                  <input type="radio" name={surface} value={id} checked={!design.catalogue?.[surface] && design[surface] === id} onChange={() => {
                    setDesign((current) => selectFinish(current, surface, id));
                    setFeedback(null);
                  }} className="accent-[var(--accent-tan)]" />
                  <span aria-hidden="true" className="size-11 shrink-0 rounded-lg border border-[var(--border-card)] bg-[var(--bg-avatar)] bg-cover bg-center"
                    style={{
                      backgroundImage: `url("${finish.maps.albedo}")`,
                      backgroundColor: finish.tint,
                      backgroundBlendMode: finish.tint ? "multiply" : undefined,
                    }} />
                  <span className="grid gap-0.5">
                    <span className="font-semibold text-[var(--ink-primary)]">{finish.label}</span>
                    <span className="text-xs text-[var(--ink-muted)]">{finish.category} · {finish.finish}</span>
                  </span>
                </label>
              ))}
            </fieldset>}
          </div>
          <section aria-label="Design selection summary" className="grid gap-3 border-t border-[var(--border-rule)] pt-4">
            <h2 className={sectionLabel}>Selected finishes</h2>
            <dl className="grid gap-3.5 text-xs">
              {finishFields.map((field) => {
                const visibleDesign = showOriginal && comparison ? comparison : design;
                const selection = visibleDesign.catalogue?.[field];
                const snapshot = selection?.snapshot;
                const finishes = finishGroups[field].finishes as Record<string, { label: string }>;
                return (
                  <div key={field} className="grid gap-1">
                    <dt className="text-[11px] text-[var(--ink-muted)]">{finishGroups[field].label}</dt>
                    <dd className="flex items-center justify-between gap-2">
                      <span className="min-w-0 break-words font-medium text-[var(--ink-primary)]">{snapshot
                        ? [snapshot.name, snapshot.variant, `SKU ${snapshot.sku}`].filter(Boolean).join(" · ")
                        : selection ? `Saved product ${selection.productId}` : finishes[visibleDesign[field]].label}</span>
                      {selection && <button type="button" className={cn(btnChip, "shrink-0")} disabled={applying || showOriginal}
                        aria-label={`Clear ${finishGroups[field].label} selection`}
                        onClick={() => {
                          setDesign((current) => selectFinish(current, field, defaultFinishes[field]));
                          setFeedback(null);
                        }}>Clear</button>}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </section>
          {applying && <p className="text-xs text-[var(--ink-secondary)]" role="status">Preparing catalogue finish…</p>}
          {feedback && (
            <p role={feedback.error ? "alert" : "status"}
              className={cn("rounded-[12px] border px-3.5 py-2.5 text-[13px]",
                feedback.error ? "border-[#f0c8c8] bg-[var(--status-lost-bg)] text-[var(--status-lost-ink)]"
                  : "border-[var(--border-card)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]")}>
              {feedback.message}
            </p>
          )}
        </form>
      </div>
    </section>
  );
}