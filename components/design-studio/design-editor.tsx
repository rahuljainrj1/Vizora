"use client";

import { RailPicker, useRails, linkedRail } from "./rail-picker";
import styles from "./studio.module.css";
import { systems, partLabels } from "@/lib/kitchen-rendering/railings";
import { Radio } from "@/components/ui/radio";
import { buttonVariants, FilterPill } from "@/components/ui/button";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import dynamic from "next/dynamic";
import { Columns2, RotateCcw } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { saveDesign, saveWorkspaceDesign, useDesigns } from "./design-storage";
import type { CatalogueReference } from "@/lib/product-assets/materials";
import { captureSelection } from "./material-snapshots";
import { CatalogueFinishes } from "./catalogue-finishes";
import {
  viewLabels, surfaceLabel, cameraSchema, defaultFinishes, designSchema, finishFields, finishGroups, layouts, photoLayoutLabel,
  lightingPresets, lightingSchema, selectFinish, type FinishField, type KitchenDesign,
} from "./designs";

// Same Vizora tokens, buttons and chips as the Product Catalogue page.
// TODO: these are duplicated from the catalogue workspace. Move them into one shared module.

// CatalogueFinishes still reads the app-level tokens, so map them to the same palette.

const btnAccent = buttonVariants({ variant: "warm", size: "compact" });
const btnSecondary = buttonVariants({ variant: "outline", size: "compact" });
const btnChip = buttonVariants({ variant: "chip", size: "chip" });
const fieldPill = "vizora-control min-h-(--vizora-compact-size) rounded-control border border-[var(--border-input)] bg-[var(--bg-surface)] px-2.5 text-[var(--ink-primary)] outline-none placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-tan)] disabled:opacity-50";
const sectionLabel = "vizora-section-label";
const fieldLabel = "text-label font-medium text-[var(--ink-secondary)]";

const KitchenViewport = dynamic(() => import("./kitchen-viewport"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center bg-[#e3ddd2] text-detail text-[var(--ink-primary)]" role="status">Loading 3D preview…</div>,
});

const KitchenSession=dynamic(()=>import("../sessions/session-create-workspace").then(m=>m.SessionCreateWorkspace),{ssr:false,loading:()=> <p role="status">Preparing kitchen session…</p>});
const Presentation = dynamic(() => import("./presentation"), { ssr: false });

export function DesignEditor({ workspaceId, id, present = false }: { workspaceId: string; id: string; present?: boolean }) {
  const { designs, loading, error, workspaceCopy, cloudError } = useDesigns(workspaceId,id);
  const design = designs.find((item) => item.id === id);

  if (!loading && design) return <KitchenEditor present={present} initialDesign={design} workspaceCopy={workspaceCopy} workspaceId={workspaceId} />;

  return (
    <section className="grid min-h-[calc(100dvh-var(--vizora-header-inset))] place-content-center gap-1.5 bg-[var(--bg-page)] p-6 text-center text-[var(--ink-dashboard)]">
      <h1 className="text-h1 font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
        {loading ? "Loading design…" : "Design unavailable"}
      </h1>
      {!loading && (
        <p className="text-detail text-[var(--ink-secondary)]">
          {cloudError?"Workspace sync unavailable. Retry when connected.":error ? "Browser storage couldn’t be read." : "No matching local or workspace design."}
        </p>
      )}
    </section>
  );
}

function KitchenEditor({ initialDesign, workspaceId, present, workspaceCopy }: { workspaceCopy?:KitchenDesign; initialDesign: KitchenDesign; workspaceId: string; present: boolean }) {
  const [cloudSaved,setCloudSaved]=useState(false);
  const [sharing,setSharing]=useState(false);
  const [presenting, setPresenting] = useState(present);
  const [design, setDesign] = useState(initialDesign);
  const [surface, setSurface] = useState<FinishField>("cabinet");
  const [showCatalogue, setShowCatalogue] = useState(initialDesign.layout !== "gallery");
  const inventory = useRails(workspaceId,design.layout==="gallery");
  const preview = useRef<string|null>(null);
  const onPreview = useCallback((url:string|null)=>{ preview.current=url; },[]);
  const options = design.options ?? [];
  const [activeOption, setActiveOption] = useState(-1);
  const gallery = design.layout==="gallery";
  const photoOnly = design.layout==="gallery" && !!design.railProduct?.photoOnly;
  function optionLabel(item:KitchenDesign) {
    if(item.layout==="gallery")return item.railProduct?.sku || item.spare || item.railing || "CBP-01";
    return item.catalogue?.cabinet?.snapshot?.name || finishGroups.cabinet.finishes[item.cabinet].label;
  }
  function withLink(item:KitchenDesign) {
    if(item.layout!=="gallery" || item.railProduct)return item;
    const sku=item.spare || item.railing || "CBP-01";
    const matches=inventory?.products.filter(p=>p.sku===sku && p.documentId && (!item.spare || p.parent===(item.railing || "CBP-01")));
    if(matches?.length!==1)return item;
    return {...item,railProduct:linkedRail(matches[0]).railProduct};
  }
  function restoreOption(index:number){
    preview.current=null;
    setDesign({...options[index],options,preview:undefined,name:design.name,id:design.id});
    setActiveOption(index);
    setComparison(null);
    setShowOriginal(false);
    setFeedback(null);
  }
  const [reset, setReset] = useState(0);
  const [comparison, setComparison] = useState<KitchenDesign | null>(null);
  const [showOriginal, setShowOriginal] = useState(false);
  useLayoutEffect(()=>{preview.current=null;},[design.layout,design.room,design.camera,design.lighting,
    design.cabinet,design.worktop,design.floor,design.wall,design.backsplash,design.catalogue,showOriginal]);
  const displayed = showOriginal && comparison ? comparison : design;
  const [applying, setApplying] = useState(false);
  const applyingRequest = useRef<AbortController | null>(null);
  useEffect(() => () => applyingRequest.current?.abort(), []);
  const [feedback, setFeedback] = useState<{ message: string; error: boolean } | null>(null);

  function updateDesign(values: Partial<KitchenDesign>) {
    setActiveOption(-1);
    if ("railProduct" in values || "layout" in values) {
      setShowOriginal(false);
      setComparison(null);
    }
    preview.current=null;
    setDesign((current) => ({ ...current, ...values }));
    setFeedback(null);
  }

  async function applyCatalogue(reference: CatalogueReference) {
    if (applyingRequest.current) return;
    const controller = new AbortController();
    applyingRequest.current = controller;
    setActiveOption(-1);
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

  const [saving,setSaving]=useState(false);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || applyingRequest.current || showOriginal) return;
    if (gallery && design.railProduct && !inventory?.products.some(row=>row.id===design.railProduct?.id && row.sku===design.railProduct?.sku)) {
      setFeedback({message:"Check the linked product before saving. It could not be verified in this workspace.",error:true});
      return;
    }
    const result = designSchema.safeParse(withLink(design));
    if (!result.success) {
      setFeedback({ message: result.error.issues[0].message, error: true });
      return;
    }

    let local=false;
    try{saveDesign(workspaceId,result.data);local=true;}catch{/* Workspace save can still succeed. */}
    if(local&&(workspaceId==="visual-fixture"||gallery)){setFeedback({message:"Saved in this browser.",error:false});return;}
    setSaving(true);
    setFeedback({message:"Saving to workspace…",error:false});
    const saved=await saveWorkspaceDesign(workspaceId,result.data).catch(()=>false);
    setSaving(false);
    if(saved)setCloudSaved(true);
    setFeedback({message:saved?"Saved to workspace.":local?"Saved in this browser. Workspace sync unavailable.":"Save failed. Keep this page open and retry.",error:!saved&&!local});
  }

  if(sharing)return <div className="vizora-page"><button type="button" className={btnSecondary} onClick={()=>setSharing(false)}>Back to kitchen design</button><KitchenSession kitchen={design}/></div>;
  if (presenting) return <Presentation workspaceId={workspaceId} design={design} edit={() => setPresenting(false)} />;

  return (
    <section className="vizora-reference-controls flex min-h-[calc(100dvh-var(--vizora-header-inset))] flex-col bg-[var(--bg-page)] text-reading text-[var(--ink-dashboard)] desktop:h-[calc(100dvh-var(--vizora-header-inset))]">
      <h1 className="sr-only">Design Studio</h1>
      <div className={styles.workspace}>
        <section aria-label={design.layout === "gallery" ? "Railing preview" : "Kitchen preview"} className={styles.stage}>
          <div className={styles.toolbar}>
            <div className={styles.pills}>
              {options.map((option,i)=><button key={i} type="button" aria-pressed={i===activeOption} disabled={applying} onClick={()=>restoreOption(i)}>
                {String.fromCharCode(65+i)} · {optionLabel(option)}
              </button>)}
              {options.length<4 && <button type="button" disabled={applying || showOriginal} onClick={()=>{
                const copy=withLink({...design,preview:photoOnly ? undefined : preview.current ?? undefined,options:undefined});
                setDesign({...design,options:[...options,copy]});setActiveOption(options.length);
              }}>+ Keep option</button>}
            </div>
            <span>{options.length} / 4 options</span>
          </div>
          <div className={styles.frame}>
            <KitchenViewport workspaceId={workspaceId} reset={reset} design={showOriginal ? {...design,cabinet:displayed.cabinet,worktop:displayed.worktop,backsplash:displayed.backsplash,wall:displayed.wall,floor:displayed.floor,catalogue:displayed.catalogue} : design} preview={onPreview} />
            {!comparison && <div className={styles.badge}><i/>{gallery?"Gallery":"Kitchen"} · {optionLabel(displayed)}</div>}
            {!photoOnly && <button className={styles.chip} type="button" onClick={()=>{setShowCatalogue(!!design.catalogue?.[surface]);document.querySelector('[aria-label="Surface"]')?.scrollIntoView({block:"center"});}}>
              {!displayed.catalogue?.[surface] && <span style={{backgroundImage:'url("'+(finishGroups[surface].finishes as Record<string,{maps:{albedo:string}}>)[displayed[surface]].maps.albedo+'")'}}/>}
              <span>{displayed.catalogue?.[surface]?.snapshot?.name || (finishGroups[surface].finishes as Record<string,{label:string}>)[displayed[surface]].label}
              <small>{surfaceLabel(design.layout,surface)}</small></span>
            </button>}
            {comparison && <span className="absolute left-3 top-3 inline-flex items-center rounded-3xl border border-[var(--border-card)] bg-[var(--bg-surface)] px-[9px] py-0.5 text-caption font-semibold text-[var(--ink-secondary)]">
              {showOriginal ? "Original finishes" : "Current finishes"}
            </span>}
          </div>
          <div className={styles.controls} hidden={photoOnly} aria-label="View controls" role="group">
            <Label htmlFor="kitchen-view" className="sr-only">Camera view</Label>
            <Select id="kitchen-view" className={cn(fieldPill, "w-auto min-w-36")} value={design.camera} onChange={(event) => updateDesign({ camera: cameraSchema.parse(event.target.value) })}>
              {Object.entries(viewLabels(design.layout, design.spare)).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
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
          <div className={styles.strip}>
            {options.map((option,i)=><div key={i} data-active={i===activeOption}>
              <button type="button" disabled={applying} onClick={()=>restoreOption(i)}>
                {!option.railProduct?.photoOnly && <span className={styles.sample} style={{backgroundImage:'url("'+(option.preview || finishGroups.cabinet.finishes[option.cabinet].maps.albedo)+'")'}}/>}
                <strong>{optionLabel(option)}</strong>
                <small>{option.railProduct?.photoOnly ? "Supplier image" : [option.catalogue?.worktop?.snapshot?.name??finishGroups.worktop.finishes[option.worktop].label,lightingPresets[option.lighting]].join(" · ")}</small>
              </button>
              {!gallery&&option.layout!=="gallery"&&<Select aria-label={"Copy finish from option "+(i+1)} disabled={applying||showOriginal} className="max-w-32 text-detail" value="" onChange={e=>{
                const field=e.target.value as typeof finishFields[number];
                const catalogue={...design.catalogue};
                const ref=option.catalogue?.[field];
                if(ref)catalogue[field]=ref;
                else delete catalogue[field];
                updateDesign({[field]:option[field],catalogue,preview:undefined});
              }}><option value="" disabled>Copy finish…</option>{finishFields.map(f=><option key={f} value={f}>{finishGroups[f].label}</option>)}</Select>}
              <button type="button" aria-label={"Remove option "+(i+1)} onClick={()=>updateDesign({options:options.filter((_,j)=>i!==j)})}>×</button>
            </div>)}
            {!options.length && <span>Keep up to four combinations, then save your design.</span>}
          </div>
        </section>

        <form id="kitchen-design" onSubmit={save} className={styles.inspector}>
          <div className="flex flex-wrap gap-2">
            {!cloudSaved&&workspaceCopy&&JSON.stringify(initialDesign)!==JSON.stringify(workspaceCopy)&&<div role="status" className="grid w-full gap-1 text-detail">
              <p>The workspace has a different copy. Saving replaces that copy.</p>
              <button type="button" disabled={applying||saving} className={btnSecondary} onClick={()=>{
                if(!confirm("Load the workspace design and replace your local draft?"))return;
                setDesign(workspaceCopy);setActiveOption(-1);setComparison(null);setShowOriginal(false);setCloudSaved(true);
                try{saveDesign(workspaceId,workspaceCopy);}catch{setFeedback({message:"Workspace copy opened. Local storage unavailable.",error:true});}
              }}>Load workspace copy</button>
            </div>}
            {!gallery&&<button id="share-kitchen" type="button" disabled={applying||showOriginal} className={btnAccent} onClick={()=>{
              const result=designSchema.safeParse(design);
              if(!result.success){setFeedback({message:result.error.issues[0].message,error:true});return;}
              try{saveDesign(workspaceId,result.data);}catch{/* The session retains the active draft. */}
              void saveWorkspaceDesign(workspaceId,result.data).catch(()=>false);
              setDesign({...result.data,preview:preview.current??undefined});
              setSharing(true);
            }}>Create session</button>}
            <button type="submit" className={btnSecondary} disabled={saving || applying || showOriginal}>Save design</button>
            <button type="button" className={btnSecondary} disabled={applying || showOriginal} onClick={() => setPresenting(true)}>Present</button>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="kitchen-name" className={fieldLabel}>Design name</Label>
            <input id="kitchen-name" required maxLength={80} value={design.name} onChange={(event) => updateDesign({ name: event.target.value })}
              className={cn(fieldPill, "w-full desktop:h-[34px]")} />
          </div>
          {design.room ? <p className="text-detail text-[var(--ink-secondary)]">{photoLayoutLabel} · Approximate dimensions</p> : <div className="grid gap-1.5">
            <Label htmlFor="kitchen-layout" className={fieldLabel}>Layout</Label>
            <Select id="kitchen-layout" className={cn(fieldPill, "w-full desktop:h-[34px]")} value={design.layout} onChange={(event) => updateDesign({ layout: designSchema.shape.layout.parse(event.target.value) })}>
              {Object.entries(layouts).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </Select>
          </div>}
          {gallery && <RailPicker inventory={inventory} design={withLink(design)} change={updateDesign}/>}
          {gallery && <details className={styles.reference}><summary>3D catalogue references</summary><div className="grid gap-2">
            <Label htmlFor="system" className={fieldLabel}>Railing system</Label>
            <Select id="system" className={cn(fieldPill, "w-full desktop:h-[34px]")}
              value={design.railing ?? "CBP-01"} onChange={e => updateDesign({
                railProduct:undefined, railing: designSchema.shape.railing.parse(e.target.value), spare: undefined, camera: "main",
              })}>
              {Object.entries(systems).map(([code, item]) => <option key={code} value={code}>{item.supplier} · {code}</option>)}
            </Select>
            <Label htmlFor="spare" className={fieldLabel}>Assembly or spare part</Label>
            <Select id="spare" className={cn(fieldPill, "w-full desktop:h-[34px]")}
              value={design.spare ?? ""} onChange={e => updateDesign({railProduct:undefined, spare: e.target.value || undefined, camera: "main"})}>
              <option value="">Complete railing</option>
              {systems[design.railing ?? "CBP-01"].parts.map((sku,i) =>
                <option key={sku} value={sku}>{partLabels[i]} · {sku}</option>)}
            </Select>
            <p className="text-caption text-[var(--ink-secondary)]">
              Catalogue p. {systems[design.railing ?? "CBP-01"].page} · Reconstructed for visualisation. Verify dimensions before fabrication.
            </p>
          </div></details>}
          {!photoOnly && <>
          <div className="grid gap-3 border-t border-[var(--border-rule)] pt-4">
            <h2 className={sectionLabel}>Materials</h2>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Surface">
              {finishFields.map((field) => (
                <FilterPill key={field} active={field === surface} onClick={() => setSurface(field)}>
                  {surfaceLabel(design.layout, field)}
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
            ) : <fieldset disabled={applying || showOriginal} className={styles.swatches}>
              <legend className="sr-only">{surfaceLabel(design.layout, surface)} finish</legend>
              {Object.entries(finishGroups[surface].finishes).map(([id, finish]) => (
                <label key={id} className="flex cursor-pointer items-center gap-2.5 rounded-[12px] border border-[var(--border-card)] bg-[var(--bg-surface)] p-2 text-label transition-colors hover:border-[var(--border-input)] motion-reduce:transition-none has-checked:border-[var(--accent-tan)] has-checked:ring-1 has-checked:ring-[var(--accent-tan)]">
                  <Radio name={surface} value={id} checked={!design.catalogue?.[surface] && design[surface] === id} onChange={() => {
                    setActiveOption(-1);
                    setDesign((current) => selectFinish(current, surface, id));
                    setFeedback(null);
                  }} />
                  <span aria-hidden="true" className="size-11 shrink-0 rounded-lg border border-[var(--border-card)] bg-[var(--bg-avatar)] bg-cover bg-center"
                    style={{
                      backgroundImage: `url("${finish.maps.albedo}")`,
                      backgroundColor: finish.tint,
                      backgroundBlendMode: finish.tint ? "multiply" : undefined,
                    }} />
                  <span className="grid gap-0.5">
                    <span className="font-semibold text-[var(--ink-primary)]">{finish.label}</span>
                    <span className="text-caption text-[var(--ink-muted)]">{finish.category} · {finish.finish}</span>
                  </span>
                </label>
              ))}
            </fieldset>}
          </div>
          <section aria-label="Design selection summary" className="grid gap-3 border-t border-[var(--border-rule)] pt-4">
            <h2 className={sectionLabel}>Selected finishes</h2>
            {gallery && <p className="text-detail">{optionLabel(displayed)} · {withLink(displayed).railProduct ? "Catalogue selection":"3D reference"}</p>}
            <dl className="grid gap-3.5 text-detail">
              {finishFields.map((field) => {
                const visibleDesign = displayed;
                const selection = visibleDesign.catalogue?.[field];
                const snapshot = selection?.snapshot;
                const finishes = finishGroups[field].finishes as Record<string, { label: string }>;
                return (
                  <div key={field} className="grid gap-1">
                    <dt className="flex justify-between text-caption text-[var(--ink-muted)]">{surfaceLabel(design.layout, field)}
                    <button type="button" className="underline" onClick={event=>{setSurface(field);setShowCatalogue(!!selection);event.currentTarget.form?.querySelector('[aria-label="Surface"]')?.scrollIntoView({block:"center"});}}>Replace</button></dt>
                    <dd className="flex items-center justify-between gap-2">
                      <span className="min-w-0 break-words font-medium text-[var(--ink-primary)]">{snapshot
                        ? [snapshot.name, snapshot.variant, `SKU ${snapshot.sku}`].filter(Boolean).join(" · ")
                        : selection ? `Saved product ${selection.productId}` : finishes[visibleDesign[field]].label}</span>
                      {selection && <button type="button" className={cn(btnChip, "shrink-0")} disabled={applying || showOriginal}
                        aria-label={`Clear ${surfaceLabel(design.layout, field)} selection`}
                        onClick={() => {
                          setDesign((current) => selectFinish(current, field, defaultFinishes[field]));
                          setFeedback(null);
                        }}>Clear</button>}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </section></>}
          {applying && <p className="text-detail text-[var(--ink-secondary)]" role="status">Preparing catalogue finish…</p>}
          {feedback && (
            <p role={feedback.error ? "alert" : "status"}
              className={cn("rounded-[12px] border px-3.5 py-2.5 text-caption",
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