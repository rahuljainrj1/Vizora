"use client";
import { lightOptions } from "./light-presets";
import { orderedRailEdges, runFor } from "../../../lib/kitchen-rendering/footprint";
import { assembly } from "./assembly";
import dynamic from "next/dynamic";
import { roomRailStyle, blankPlan, blankRun, type Plan } from "@/lib/railing-plan";
const RailWorkspace = dynamic(() => import("@/components/sessions/session-create-workspace").then(m=>m.SessionCreateWorkspace));
import { startingProject } from "./starters";
import type { Space } from "@/lib/kitchen-rendering/space";
import { SupplierPicker, surfaceFor, useSupplierMaps } from "./supplier";
import { furnishings, selectedFurnishings } from "./furnishings";
import { estimate } from "./ideas";
import { RevealControls } from "./reveal-controls";
const DesignReview = dynamic(() => import("./design-review").then(m => m.DesignReview));
const Planner = dynamic(() => import("./planner").then(m => m.Planner));
import { PhotoGenie } from "./photo";
import { OptionSelect } from "@/components/ui/option-select";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { createStore, useStore } from "zustand";
import {
  Aperture,
  Images,
  Palette,
  Maximize,
  RotateCcw,
  Share2,
  Save,
  X,
  Footprints,
  SlidersHorizontal,
  Scan,
  Sun,
  ChevronRight,
  Box,
} from "lucide-react";
import styles from "./showroom.module.css";
import {
  catalog,
  fromSpace,
  type Project,
  decode,
  dimensions,
  finishes,
  handles,
  initial,
  money,
  price,
  type Choice,
} from "./catalog";
import type { mount } from "./scene";

function RailPreview({ profile }: { profile: number }) {
  return (
    <span className="bg-surface-soft p-1">
      <svg aria-hidden="true" width="100%" height="100%" viewBox="0 0 64 38"
        stroke="currentColor" fill="none" strokeLinejoin="round">
        {profile >= 3 && (
          <g stroke="#699894" fill="#b9dad9" fillOpacity=".6">
            <path d={profile === 4 ? "M3 3H31V34H3ZM33 3H61V34H33Z" : "M6 7H29V32H6ZM35 7H58V32H35Z"} />
            <path d="M11 24l9-10M15 26l7-8M41 24l9-10M45 26l7-8" stroke="white" />
          </g>
        )}
        {profile === 4 ? (
          <path d="M2 34H62" strokeWidth="5" />
        ) : (
          <path d="M2 4H62M4 4V36M32 4V36M60 4V36" strokeWidth="3" />
        )}
        {profile === 1 && <path d="M4 10H60M4 16H60M4 22H60M4 28H60M4 34H60" strokeWidth="1.5" />}
        {(profile === 0 || profile === 2) && (
          <path d="M4 33H60M11 4V33M18 4V33M25 4V33M39 4V33M46 4V33M53 4V33"
            strokeWidth={profile === 2 ? 4 : 1.5} />
        )}
      </svg>
    </span>
  );
}

// Start fetching the renderer while React hydrates the shell.
const loadScene = () => import("./scene");
if (typeof window !== "undefined") void loadScene().catch(() => {});
const views = ["Overview", "Focus", "Eye level", "Plan", "Walk"];
const options = (labels: string[]) =>
  labels.map((label, i) => ({ label, value: String(i) }));
const field =
  "vizora-control w-full min-w-0 rounded-control border border-hairline bg-surface px-2 py-2 text-detail";
export function Studio({ workspace = "guest", startingSpace }: { workspace?: string; startingSpace?: Space["type"] }) {
  const [store] = useState(() =>
    createStore(() => ({
      project: startingProject(startingSpace),
      index: 0,
      light: 0,
      mode: "Overview",
      parallel: false,
      stage: "styled",
    })),
  );
  const { project, index, light, mode, parallel, stage } = useStore(store);
  const [panel, setPanel] = useState<
    "item" | "estimate" | "view" | "space" | "design" | "review" | null
  >(null);
  useEffect(() => {
    const previous = document.title;
    document.title = (project.space?.type ?? "Kitchen") + " · Design Studio 2.0 · Vizora";
    return () => { document.title = previous; };
  }, [project.space?.type]);
  const products = catalog(project.space);
  const baseline = useMemo(
    () => (project.space ? fromSpace(project.space) : initial()),
    [project.space],
  );
  const original = stage === "original";
  const walk = ["Walk", "Dining", "Terrace"].includes(mode);
  function compare(next: string) {
    store.setState({ stage: next });
    if (next === "original") setPanel(null);
  }
  const [past, setPast] = useState<Project[]>([]),
    [future, setFuture] = useState<Project[]>([]);
  function commit(next: Project) {
    setPast((old) => [...old.slice(-39), project]);
    setFuture([]);
    store.setState({ project: next, stage: original ? "designed" : stage });
    message("");
    setFallback("");
  }
  const [revealing,setRevealing]=useState<boolean | "guided" | "showcase">(false);
  const [references,setReferences]=useState<File[]>([]);
  function apply(next: Project,sources?:File[]) {
    if(sources){
      setReferences(sources);
      setRevealing(!matchMedia("(prefers-reduced-motion: reduce)").matches);
    }
    if (panel === "design") {
      commit(next);
      return;
    }
    setPast([]);
    setFuture([]);
    message("");
    setFallback("");
    setLoading(true);
    store.setState({
      project: next,
      stage: "styled",
      index: 0,
      mode: "Overview",
      parallel: false,
    });
    setPanel("item");
    if (next.space === project.space) setLoading(false);
  }
  const inspector = useRef<HTMLElement>(null);
  const [presenting, setPresenting] = useState(false);
  const lastView = useRef({ mode: "Overview", parallel: false, light: 0 });
  function presentation(active: boolean) {
    if (active) lastView.current = { mode, parallel, light };
    setPanel(null);
    message("");
    setPresenting(active);
    const next = active
      ? { mode: "Overview", parallel: false, light }
      : lastView.current;
    store.setState(next);
    scene.current?.view(next.mode, next.parallel, true);
    scene.current?.present(active);
  }
  const host = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const scene = useRef<ReturnType<typeof mount> | null>(null);
  const [notice, message] = useState("");
  const supplierMaps = useSupplierMaps(project, workspace === "guest", message);
  const [fallback, setFallback] = useState("");
  const [loading, setLoading] = useState(true);
  function replay(kind:true|"guided"|"showcase"=true){
    if(!scene.current || loading)return;
    setPanel(null);
    store.setState({mode:"Overview",parallel:false,stage:original?"designed":stage});
    setRevealing(kind);
  }
  const reviewButton=<button className={styles.row} disabled={loading} onClick={()=>toggle("review")}>
    <Scan/> Design review <ChevronRight/>
  </button>;
  const key = "vizora:studio:2:" + workspace;
  useEffect(() => {
    try {
      const raw = location.hash
        ? decodeURIComponent(location.hash.slice(1))
        : localStorage.getItem(key);
      if (raw) store.setState({ project: decode(raw), index: 0 });
      if(location.hash&&!matchMedia("(prefers-reduced-motion: reduce)").matches)
        queueMicrotask(()=>setRevealing(new URLSearchParams(location.search).get("tour")==="guided"?"guided":true));
    } catch {
      queueMicrotask(() =>
        message("Could not open this design. Showing the starting space."),
      );
    }
  }, [key, store]);
  useEffect(() => {
    let ended = false;
    if (store.getState().project.space !== project.space) return;
    performance.mark("studio:mount");
    loadScene()
      .then(({ mount }) => {
        if (ended || !host.current) return;
        performance.mark("studio:module-ready");
        scene.current = mount(
          host.current,
          (index: number) => {
            if (index < 0) {
              setPanel(null);
              return;
            }
            store.setState((s) => ({
              index,
              stage: s.stage === "original" ? "designed" : s.stage,
            }));
            setPanel("item");
            inspector.current?.scrollTo(0, 0);
          },
          message,
          project.space,
        );
        const sync = () => {
          const s = store.getState();
          scene.current?.update(
            s.stage === "original" ? baseline.items : s.project.items,
            s.index,
            s.light,
            undefined,
            s.stage,
          );
          scene.current?.view(s.mode, s.parallel, true);
        };
        sync();
        setLoading(false);
      })
      .catch((error) => {
        if (!ended) {
          console.error(error);
          setRevealing(false);
          message("3D unavailable. Check WebGL and reload.");
          setLoading(false);
        }
      });
    return () => {
      ended = true;
      scene.current?.dispose();
      scene.current = null;
    };
  }, [project.space, store, baseline]);
  useEffect(
    () =>
      scene.current?.update(
        original ? baseline.items : project.items,
        index,
        light,
        original ? undefined : supplierMaps,
        stage,
      ),
    [project.items, index, light, supplierMaps, stage, baseline, original],
  );
  const focusIndex = mode === "Focus" ? index : null;
  useEffect(
    () => scene.current?.view(mode, parallel),
    [mode, parallel, focusIndex],
  );
  const p = products[index],
    c = project.items[index],
    asset = p.options[c[0]];
  const selectedSupplier = project.supplier?.[p.id];
  const surface = surfaceFor(p);
  const size = dimensions(p, c);
  const total = estimate(project);
  const suggestions = furnishings(project.space);
  const included = selectedFurnishings(project);
  function edit(next: Choice, sample = false) {
    const items = project.items.slice();
    items[index] = next;
    let supplier = project.supplier;
    if (sample && selectedSupplier) {
      supplier = { ...supplier };
      delete supplier[p.id];
    }
    commit({ ...project, items, supplier });
    message("");
    setFallback("");
  }
  function select(index: number) {
    setPanel("item");
    inspector.current?.scrollTo(0, 0);
    store.setState({
      index,
      mode: walk ? mode : "Focus",
      stage: original ? "designed" : stage,
    });
  }
  function save() {
    try {
      localStorage.setItem(key, JSON.stringify(project));
      if (location.hash) history.replaceState(null, "", location.pathname);
      message("Saved in this browser. Reopening 2.0 restores this design.");
    } catch {
      message("Browser storage unavailable. Share a link to keep this design.");
    }
  }
  const [exporting,setExporting]=useState(false);
  async function downloadDesign(blender:boolean){
    const player=scene.current;
    if(!player||exporting)return;
    setExporting(true);
    try{
      let blob:Blob;
      if(blender){
        const data=await player.blenderJob();
        if(!(data instanceof ArrayBuffer))throw Error();
        blob=new Blob([data],{type:"model/gltf-binary"});
      }else{
        const {proposal,reference}=await import("./proposal");
        const images:import("./quality").ReviewImage[]=[];
        const signal=new AbortController().signal;
        await player.review(signal,(image:import("./quality").ReviewImage)=>images.push(image));
        const photo=references[0];
        let before="";
        if(photo)before=await reference(photo);
        else{
          try{
            player.update(baseline.items,index,light,undefined,"original");
            await player.review(signal,(image:import("./quality").ReviewImage)=>{if(!before)before=image.src});
          }finally{
            if(player===scene.current)player.update(project.items,index,light,supplierMaps,stage);
          }
        }
        blob=new Blob([proposal(project,images,before,!!photo,location.origin)],{type:"text/html;charset=utf-8"});
      }
      const a=document.createElement("a");
      a.href=URL.createObjectURL(blob);
      a.download=blender?"design.glb":"Vizora-proposal.html";
      a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    }catch(error){console.error(error);message("Export failed. Wait for the design to load and retry.")}
    finally{setExporting(false)}
  }
  async function share() {
    const url =
      location.origin +
      "/showroom/v2#" +
      encodeURIComponent(JSON.stringify({ ...project, supplier: undefined }));
    try {
      await navigator.clipboard.writeText(url);
      message(
        Object.keys(project.supplier ?? {}).length
          ? "Link copied with sample substitutes for private supplier finishes."
          : "Link copied. Anyone with it can open this snapshot.",
      );
    } catch {
      setFallback(url);
      message("Copy this link to share the design.");
    }
  }
  function toggle(value: NonNullable<typeof panel>) {
    if (original && value !== "view") store.setState({ stage: "designed" });
    setPanel(panel === value ? null : value);
  }
  function camera(next: string) {
    const moving = ["Walk", "Dining", "Terrace"].includes(next);
    const projection = moving ? false : parallel;
    store.setState({ mode: next, parallel: projection });
    if (next === mode) scene.current?.view(next, projection);
    if (moving) setPanel(null);
  }
  function reset() {
    if (
      !confirm(
        "Restore this space’s original finishes? Your saved copy will stay until you save again.",
      )
    )
      return;
    setPast((old) => [...old.slice(-39), project]);
    setFuture([]);
    store.setState({
      project: {
        ...(project.space ? fromSpace(project.space) : initial()),
        name: project.name,
        budget: project.budget,
      },
      index: 0,
      light: 0,
      parallel: false,
      mode: "Overview",
    });
    scene.current?.view("Overview", false);
    setPanel(null);
    message("");
    setFallback("");
  }
  function tint(value: string) {
    edit([c[0], c[1], value, c[3], c[4], c[5], c[6]]);
  }

  const samples = p.options.map((a, i) => {
    const next: Choice = [i, c[1], c[2], c[3], c[4], c[5], c[6]];
    const delta = price(p, next) - price(p, c);
    return (
      <button
        key={a.id}
        aria-pressed={!selectedSupplier && c[0] === i}
        title={a.label + " · " + (delta > 0 ? "+" : "") + money(delta)}
        onClick={() => edit(next, true)}
      >
        {p.id.startsWith("rail") ? <RailPreview profile={i} /> : <span
          style={{
            backgroundImage: a.category === "Metal" ? "linear-gradient(120deg, #0004, #fff6 40%, #0002 70%, #fff3)" : "url(" + a.maps.albedo + ")",
            backgroundColor: a.tint ?? "#ffffff",
          }}
        />}
        {a.label}
        <small>{finishes[c[1]]}</small>
      </button>
    );
  });
  const [railDraft,setRailDraft] = useState<Plan|null>(null);
  const [railOpen,setRailOpen] = useState(false);
  const space = project.space;
  const outdoor = space?.type === "Balcony" || space?.type === "Terrace";
  const [draftGeometry,setDraftGeometry]=useState("");
  const [draftRevision,setDraftRevision]=useState(0);
  function railGeometry(items:Choice[]) {
    return JSON.stringify([space?.type,space?.edges.map(edge=>[edge,runFor(space.room,edge).length]),items.slice(0,space?.edges.length ?? 0).map(c=>c.slice(4))]);
  }
  function openRail() {
    const geometry=railGeometry(project.items);
    if (railDraft && geometry!==draftGeometry && !confirm("The space has changed. Replace your current railing draft with the new measurements?")) return;
    if (!railDraft || geometry!==draftGeometry) {
      setDraftGeometry(geometry);
      setDraftRevision(value=>value+1);
      const draft = blankPlan();
      if (space && outdoor) {
        draft.location = space.type === "Terrace" ? "Terrace" : "Balcony";
        if (space.edges.length) draft.runs = orderedRailEdges(space.room,space.edges)
          .map((run,i)=>({...blankRun(i+1),...run}));
      }
      if (outdoor && space?.edges.length && project.items.length >= space.edges.length) {
        const rails = project.items.slice(0,space.edges.length);
        const first = rails[0];
        if (rails.every(r=>r[4]===first[4])) draft.heightMm=String(1000+first[4]);
        if (rails.every(r=>r[6]===first[6])) draft.frameMm=String(15+first[6]);
        if (rails.every(r=>r[5]===first[5])) draft.transparency=String(first[5]);
        draft.bayMm="1100";
        draft.glassMm="14";
        if (rails.every(r=>r[0]===first[0])) draft.system = first[0]===4 ? "Glass with base profile" :
          first[0]===3 ? "Glass with posts" : first[0]===1 ? "Metal bars" : "Custom";
        else draft.system = "Custom";
        if (rails.every(r=>r[3]===first[3])) draft.mount=first[3]===1 ? "Face mount" : "Top mount";
        const edges = new Set<string>(space.edges);
        if (!space.room.left && !space.room.right) {
          const corners = ["Left","Right"].filter(e=>edges.has(e)).length *
            ["Front","Back"].filter(e=>edges.has(e)).length;
          draft.corners = String(corners);
          draft.ends = String(2*(edges.size-corners));
        }
      }
      setRailDraft(draft);
    }
    setPanel(null);
    setRailOpen(true);
  }
  return (
    <>
      {workspace !== "guest" && railDraft && <div hidden={!railOpen} className="fixed inset-0 z-[var(--vizora-layer-overlay)] overflow-auto bg-surface-soft text-ink" onKeyDown={e=>e.stopPropagation()}>
        <RailWorkspace key={draftRevision} studioPlan={railDraft} previewRoom={outdoor && space?.edges.length ? plan=>{
          const spec = roomRailStyle(plan,railDraft);
          if (!spec) return;
          const items = project.items.map((choice,i):Choice=>{
            if (!products[i].id.startsWith("rail")) return choice;
            const next:Choice = [...choice];
            next[0] = spec.style;
            next[3] = spec.mount ?? choice[3];
            if (plan.heightMm) next[4]=+plan.heightMm-1000;
            if (plan.frameMm) next[6]=+plan.frameMm-15;
            if (plan.transparency) next[5]=+plan.transparency;
            return next;
          });
          setDraftGeometry(railGeometry(items));
          commit({...project,items});
          setRailOpen(false);
          message("System preview · Room finish and illustrative hardware");
        } : undefined} exitStudioPlan={()=>setRailOpen(false)} />
      </div>}
    <div inert={railOpen} style={railOpen ? {visibility:"hidden"} : undefined}
      ref={root}
      className={styles.room}
      onKeyDown={(e) => {
        if (!revealing && e.key === "Escape" && !e.defaultPrevented) {
          if (presenting) presentation(false);
          else setPanel(null);
        }
      }}
    >
      <div ref={host} className={styles.canvas} aria-label="3D space" />
      {loading && <div className={styles.loading}>Preparing space…</div>}
      {revealing ? (loading ? null :
        <RevealControls scene={scene} tour={typeof revealing==="string"?revealing:""} source={revealing===true?references[0]:undefined} onDone={()=>setRevealing(false)}/>
      ) : presenting ? (
        <nav className={styles.presentation} aria-label="Architectural render">
          <button onClick={() => presentation(false)}>
            <X /> Design
          </button>
          <button
            title="Change angle"
            aria-label="Change camera angle"
            onClick={() =>
              camera(
                mode === "Overview"
                  ? "Elevation"
                  : mode === "Elevation"
                    ? "Eye level"
                    : "Overview",
              )
            }
          >
            <Scan /> <span>Angle</span>
          </button>
          <button aria-label="Replay reveal" title="Replay reveal" onClick={()=>replay()}>
            <RotateCcw/><span>Replay</span>
          </button>
          <OptionSelect
            label="Presentation lighting"
            className={styles.lightPicker}
            value={String(light)}
            options={lightOptions}
            onValueChange={(v) => store.setState({ light: +v })}
          />
          <PhotoGenie
            name={project.name}
            disabled={loading}
            capture={async (signal, progress) => {
              if (!scene.current) throw Error();
              return (await scene.current.photograph(signal, progress)) as Blob;
            }}
          />
        </nav>
      ) : (
        <>
          <header className={styles.top}>
            <Link
              href={workspace === "guest" ? "/" : "/design-studio"}
              aria-label="Leave Vizora Design Studio"
              className={styles.brand}
            >
              <i />
              <strong>Vizora</strong>
              <span>Design Studio</span>
            </Link>
            <div className={styles.actions}>
              <button
                title="Architectural render"
                aria-label="Architectural render"
                disabled={loading}
                onClick={() => presentation(true)}
              >
                <Aperture />
                <span>Render</span>
              </button>
              <button
                aria-label="My space"
                title="Photos and spaces"
                onClick={() => toggle("space")}
              >
                <Images />
                <span>My space</span>
              </button>
              <button
                aria-label="Surprise me"
                title="Budget and design"
                onClick={() => toggle("design")}
              >
                <Palette />
                <span>Surprise me</span>
              </button>
              <button onClick={save} aria-label="Save">
                <Save />
                <span>Save</span>
              </button>
              <button onClick={share} aria-label="Share">
                <Share2 />
                <span>Share</span>
              </button>
              <button
                aria-label="Fullscreen"
                onClick={async () => {
                  try {
                    if (document.fullscreenElement)
                      await document.exitFullscreen();
                    else await root.current?.requestFullscreen();
                  } catch {
                    message("Fullscreen unavailable");
                  }
                }}
              >
                <Maximize />
                <span>Fullscreen</span>
              </button>
            </div>
          </header>
          <div className={styles.compare}>
            <div role="group" aria-label="Compare room views">
              {[
                ["original", project.space ? "As captured" : "Original"],
                ["designed", "Designed"],
                ["styled", "Fully styled"],
              ].map(([key, label]) => (
                <button
                  key={key}
                  aria-pressed={stage === key}
                  onClick={() => compare(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            <small>
              {original
                ? project.space
                  ? "Estimated layout before edits"
                  : "Original kitchen finishes"
                : stage === "styled"
                  ? included.length
                    ? `${included.length} furnishings included · estimate below`
                    : suggestions.length
                      ? "Suggested furnishings · excluded from estimate"
                      : "Styling preview · no added charges"
                  : "Your finishes without styling"}
            </small>
          </div>
          {notice && (
            <div className={styles.notice} role="status">
              <button
                aria-label="Dismiss"
                onClick={() => {
                  message("");
                  setFallback("");
                }}
              >
                <X />
              </button>
              {notice}
              {fallback && (
                <input
                  className={field}
                  aria-label="Share link"
                  value={fallback}
                  onFocus={(e) => e.target.select()}
                  readOnly
                />
              )}
            </div>
          )}
          {panel && (
            <aside
              key={panel}
              ref={inspector}
              aria-label="Studio controls"
              className={[styles.panel,panel==="review"?styles.reviewPanel:""].join(" ")}
            >
              <div className={styles.heading}>
                <h2>
                  {panel==="review"?"Design review":panel === "space"
                    ? "My space"
                    : panel === "design"
                      ? "Budget & design"
                      : panel === "item"
                        ? p.name
                        : panel === "view"
                          ? "Camera & lighting"
                          : "Project estimate"}
                </h2>
                <button aria-label="Close panel" onClick={() => setPanel(null)}>
                  <X />
                </button>
              </div>
              {panel==="review"?(
                <DesignReview key={JSON.stringify([project.items,project.space,index,light,stage])}
                  scene={scene} project={project} references={references} waiting={loading}
                  edit={()=>setPanel("space")} settings={()=>setPanel("view")}/>
              ):panel === "space" || panel === "design" ? (
                <>
                {workspace !== "guest" && panel==="space" && <button onClick={openRail}>Measured railing plan</button>}
                <Planner
                  guest={workspace === "guest"}
                  project={project}
                  apply={apply}
                  design={panel === "design"}
                /></>
              ) : panel === "item" ? (
                <>
                  <OptionSelect
                    label="Product"
                    value={String(index)}
                    options={options(products.map((x) => x.name))}
                    onValueChange={(v) => select(+v)}
                  />
                  <div className="grid gap-2">
                    <div className="flex justify-between">
                      {p.id.startsWith("rail") ? "Railing style" : "Material"}{" "}
                      <span className="opacity-75">
                        {selectedSupplier?.label ?? asset.label}
                      </span>
                    </div>
                    <div className={styles.mini}>{samples}</div>
                  </div>
                  {surface && workspace !== "guest" && (
                    <SupplierPicker
                      key={p.id}
                      surface={surface}
                      choose={(value) => {
                        const items = project.items.slice();
                        items[index] = [
                          c[0],
                          c[1],
                          "#ffffff",
                          c[3],
                          c[4],
                          c[5],
                          c[6],
                        ];
                        commit({
                          ...project,
                          items,
                          supplier: { ...project.supplier, [p.id]: value },
                        });
                      }}
                    />
                  )}
                  {selectedSupplier && (
                    <p>
                      {supplierMaps?.[p.id]
                        ? "Catalogue texture · demo rate."
                        : "Showing substitute until texture loads."}{" "}
                      Public links use the sample finish.
                    </p>
                  )}
                  {!selectedSupplier && <div className="grid gap-2">
                    Colour tint
                    <div className={styles.colours}>
                      {[
                        "#ffffff",
                        "#f0d5b5",
                        "#b9b6ad",
                        "#585754",
                        "#ad8059",
                      ].map((colour, i) => (
                        <button
                          key={colour}
                          aria-label={
                            ["Original", "Sand", "Grey", "Charcoal", "Caramel"][
                              i
                            ]
                          }
                          aria-pressed={colour === c[2]}
                          style={{ backgroundColor: colour }}
                          onClick={() => tint(colour)}
                        />
                      ))}
                      <input
                        type="color"
                        aria-label="Custom tint"
                        value={c[2]}
                        onChange={(e) => tint(e.target.value)}
                      />
                    </div>
                  </div>}
                  <div className="grid gap-1">
                    Finish
                    <OptionSelect
                      label="Finish"
                      value={String(c[1])}
                      options={options(finishes)}
                      onValueChange={(v) =>
                        edit([c[0], +v, c[2], c[3], c[4], c[5], c[6]])
                      }
                    />
                  </div>
                  {p.handles && (
                    <div className="grid gap-1">
                      Handle style
                      <OptionSelect
                        label="Handle"
                        value={String(c[3])}
                        options={options(handles)}
                        onValueChange={(v) =>
                          edit([c[0], c[1], c[2], +v, c[4], c[5], c[6]])
                        }
                      />
                    </div>
                  )}
                  {p.id.startsWith("rail") && (
                    <>
                      {(() => {
                        const parts=assembly(p.size[0]/1000,c);
                        return <details>
                          <summary className="cursor-pointer">Components · {p.size[0]} mm run</summary>
                          <p>{parts.posts ? parts.posts+" posts · "+parts.posts+" mounting plates · "+Math.round(parts.handrail*1000)+" mm handrail" : Math.round(parts.channel*1000)+" mm base channel"}</p>
                          {parts.panels>0 && <p>{parts.panels} glass panels · {Math.round(parts.panelWidth*1000)} × {Math.round(parts.panelHeight*1000)} × 14 mm each</p>}
                          <p>{parts.clamps} clamps · {parts.bolts} visible anchors</p>
                          <p>Preview quantities only. Verify dimensions and fixings on site.</p>
                        </details>;
                      })()}
                      <OptionSelect
                        label="Mounting"
                        value={String(c[3])}
                        options={options(["Slab top", "Face mount"])}
                        onValueChange={(v) =>
                          edit([c[0], c[1], c[2], +v, c[4], c[5], c[6]])
                        }
                      />
                      {["Height", "Glass transparency", "Frame thickness"].map(
                        (name, i) => {
                          if ((i === 1 && c[0] < 3) || (i === 2 && c[0] === 4))
                            return null;
                          const value = Number(c[4 + i]);
                          return (
                            <label key={name}>
                              {name} · {value + [1000, 0, 15][i]}
                              {i === 1 ? "%" : " mm"}
                              <input
                                type="range"
                                min={0}
                                max={[350, 95, 60][i]}
                                value={value}
                                onChange={(e) => {
                                  const next: Choice = [...c];
                                  next[4 + i] = +e.target.value;
                                  edit(next);
                                }}
                              />
                            </label>
                          );
                        },
                      )}
                      <p>
                        Visual study only. Confirm site dimensions and
                        installation requirements with a qualified professional.
                      </p>
                    </>
                  )}
                  {size.length > 0 && <h3>Dimensions</h3>}
                  {p.id.startsWith("upper")
                    ? ["Width", "Height", "Depth"].map((x, i) => (
                        <label key={x} className="grid gap-1">
                          {x} · {size[i]} mm
                          <input
                            type="range"
                            min={p.size[i] - [350, 350, 120][i]}
                            max={p.size[i]}
                            step={10}
                            value={size[i]}
                            onChange={(e) => {
                              const next: Choice = [...c];
                              next[4 + i] = p.size[i] - Number(e.target.value);
                              edit(next);
                            }}
                          />
                        </label>
                      ))
                    : size.length > 0 && (
                        <p>
                          {size.join(" × ")} mm
                          <br />
                          Width × height × depth
                        </p>
                      )}
                  <button
                    className={styles.row}
                    onClick={() => setPanel("estimate")}
                  >
                    Item estimate <strong>{money(price(p, c))}</strong>
                    <ChevronRight />
                  </button>
                </>
              ) : panel === "view" ? (
                <>
                  <button className={styles.row} disabled={loading} onClick={()=>replay()}>
                    <RotateCcw/> Replay reveal <ChevronRight/>
                  </button>
                  <button className={styles.row} disabled={loading} onClick={()=>camera("Walk")}>
                    <Footprints/> Explore <ChevronRight/>
                  </button>
                  <button className={styles.row} disabled={loading} onClick={()=>replay("guided")}>
                    <Aperture/> Guided tour <ChevronRight/>
                  </button>
                  <button className={styles.row} disabled={loading} onClick={()=>replay("showcase")}>
                    <Box/> Product showcase <ChevronRight/>
                  </button>
                  {reviewButton}
                  <div className="grid gap-1">
                    Camera
                    <OptionSelect
                      label="Camera"
                      value={mode}
                      options={(project.space
                        ? views
                        : [...views, "Dining", "Terrace"]
                      ).map((label) => ({ label, value: label }))}
                      onValueChange={camera}
                    />
                  </div>
                  <div className="grid gap-1">
                    Lighting
                    <OptionSelect
                      label="Light"
                      value={String(light)}
                      options={lightOptions}
                      onValueChange={(v) => store.setState({ light: +v })}
                    />
                  </div>
                  <button
                    className={styles.row}
                    disabled={walk || mode === "Plan"}
                    aria-pressed={parallel || mode === "Plan"}
                    onClick={() => store.setState({ parallel: !parallel })}
                  >
                    <Box />
                    {parallel || mode === "Plan"
                      ? "Orthographic"
                      : "Perspective"}
                  </button>
                  <button
                    className={styles.row}
                    onClick={() => {
                      store.setState({ mode: "Overview", parallel: false });
                      scene.current?.view("Overview", false);
                      setPanel(null);
                    }}
                  >
                    <RotateCcw />
                    Reset camera
                  </button>
                  <p>
                    Drag to orbit, scroll or pinch to zoom. Select a surface to
                    change its finish.
                  </p>
                </>
              ) : (
                <>
                  <label className="grid gap-1">
                    Project name
                    <input
                      className={field}
                      maxLength={60}
                      value={project.name}
                      onChange={(e) => {
                        store.setState({
                          project: { ...project, name: e.target.value },
                        });
                        message("");
                        setFallback("");
                      }}
                    />
                  </label>
                  <strong className="text-h4">{money(total)}</strong>
                  <button className={styles.row} disabled={loading||exporting||original} onClick={()=>downloadDesign(false)}>
                    <Images/> {exporting?"Preparing export…":"Download customer package"} <ChevronRight/>
                  </button>
                  <p>Printable HTML with {references[0]?"your uploaded reference":"a baseline comparison"}, views, estimate and tour link.</p>
                  <button className={styles.row} disabled={loading||exporting||original} onClick={()=>downloadDesign(true)}>
                    <Box/> Export Blender job <ChevronRight/>
                  </button>
                  <p>Includes scene textures and the guided camera path.</p>
                  {reviewButton}
                  {project.budget && (
                    <p>
                      {money(Math.abs(project.budget - total))}{" "}
                      {total > project.budget ? "over budget" : "remaining"}
                    </p>
                  )}
                  {suggestions.length > 0 && (
                    <details>
                      <summary className="cursor-pointer">
                        Suggested furnishings · {included.length} included
                      </summary>
                      <p>
                        Optional demo prices. Fully styled previews all
                        suggestions.
                      </p>
                      {suggestions.map((piece, i) => (
                        <label key={piece.id} className={styles.row}>
                          <input
                            type="checkbox"
                            checked={
                              project.extras?.includes(piece.id) ?? false
                            }
                            onChange={(e) =>
                              commit({
                                ...project,
                                extras: e.target.checked
                                  ? [...(project.extras ?? []), piece.id]
                                  : project.extras?.filter(
                                      (id) => id !== piece.id,
                                    ),
                              })
                            }
                          />
                          <span>
                            {piece.name}
                            {piece.kind === "plant" ? " " + (i + 1) : ""}
                          </span>
                          <span>{money(piece.price)}</span>
                        </label>
                      ))}
                    </details>
                  )}
                  <button
                    className={styles.row}
                    onClick={() => toggle("design")}
                  >
                    Budget & alternatives <ChevronRight />
                  </button>
                  <div className="flex justify-between">
                    <button
                      disabled={!past.length}
                      onClick={() => {
                        setFuture([project, ...future]);
                        store.setState({ project: past[past.length - 1] });
                        setPast(past.slice(0, -1));
                      }}
                    >
                      Undo
                    </button>
                    <button
                      disabled={!future.length}
                      onClick={() => {
                        setPast([...past, project]);
                        store.setState({ project: future[0] });
                        setFuture(future.slice(1));
                      }}
                    >
                      Redo
                    </button>
                  </div>
                  <a
                    className={styles.row}
                    href={
                      "mailto:?subject=" +
                      encodeURIComponent("Quote request · " + project.name) +
                      "&body=" +
                      encodeURIComponent(
                        [
                          "Please quote the following configuration.",
                          ...included.map((p) => p.name),
                          ...products.map((x, i) =>
                            [
                              x.name,
                              project.supplier?.[x.id]?.label ??
                                x.options[project.items[i][0]].label,
                              finishes[project.items[i][1]],
                              dimensions(x, project.items[i]).join(" × "),
                            ].join(" · "),
                          ),
                        ].join("\n"),
                      )
                    }
                  >
                    Draft quote request <ChevronRight />
                  </a>
                  <p>
                    Demo rates for {products.length} items. Excludes appliances,
                    installation and taxes.
                  </p>
                  <div>
                    {products.map((x, i) => (
                      <button
                        key={x.id}
                        className={styles.row}
                        onClick={() => select(i)}
                      >
                        <span>
                          {x.name}
                          <small className="block opacity-75">
                            {project.supplier?.[x.id]?.label ??
                              x.options[project.items[i][0]].label}
                          </small>
                        </span>
                        {money(price(x, project.items[i]))}
                      </button>
                    ))}
                  </div>
                  <button className={styles.row} onClick={reset}>
                    <RotateCcw />
                    Reset design
                  </button>
                </>
              )}
            </aside>
          )}
          {walk && (
            <div className={styles.steps}>
              {!project.space && (
                <div>
                  {["Walk", "Dining", "Terrace"].map((place) => (
                    <button key={place} onClick={() => camera(place)}>
                      {place === "Walk" ? (space?.type ?? "Kitchen") : place}
                    </button>
                  ))}
                </div>
              )}
              <span>Drag to look · WASD to walk</span>
              <div>
                {(
                  [
                    ["Left", "←", 0, -1],
                    ["Forward", "↑", 1, 0],
                    ["Back", "↓", -1, 0],
                    ["Right", "→", 0, 1],
                  ] as const
                ).map(([label, symbol, f, r]) => (
                  <button
                    key={label}
                    aria-label={label}
                    onClick={() => scene.current?.move(f * 0.35, r * 0.35)}
                  >
                    {symbol}
                  </button>
                ))}
              </div>
            </div>
          )}
          <footer className={styles.bar}>
            <div className={styles.tools}>
              <button
                aria-label="Walk"
                aria-pressed={walk}
                title={walk ? "Exit walk" : "Walk through space"}
                onClick={() => camera(walk ? "Overview" : "Walk")}
              >
                <Footprints />
              </button>
              <button
                aria-label="Camera and lighting"
                aria-expanded={panel === "view"}
                title="Camera and lighting"
                onClick={() => toggle("view")}
              >
                <Sun />
              </button>
              <button
                aria-label="Focus on item"
                title="Focus on item"
                onClick={() => camera(mode === "Focus" ? "Overview" : "Focus")}
              >
                <Scan />
              </button>
              <button
                aria-label="Configure item"
                title={"Configure " + p.name}
                aria-expanded={panel === "item"}
                onClick={() => toggle("item")}
              >
                <SlidersHorizontal />
              </button>
              <PhotoGenie
                name={project.name}
                disabled={loading}
                capture={async (signal, progress) => {
                  if (!scene.current) throw Error();
                  return (await scene.current.photograph(
                    signal,
                    progress,
                  )) as Blob;
                }}
              />
            </div>
            {(panel === "item" || original) && (
              <div
                className={styles.tray}
                role="group"
                aria-label={p.name + " materials"}
              >
                {original ? (
                  <button onClick={() => compare("designed")}>
                    Return to design
                  </button>
                ) : (
                  samples
                )}
              </div>
            )}
            {workspace !== "guest" && outdoor ? <button className={styles.estimate} onClick={openRail}>
              <span>Railing plan<strong>{railDraft ? "Resume" : "Measure & price"}</strong></span><ChevronRight/>
            </button> : <button
              className={styles.estimate}
              aria-label="Project estimate"
              aria-expanded={panel === "estimate"}
              onClick={() => toggle("estimate")}
            >
              <span>
                Project estimate<strong>{money(total)}</strong>
                {project.budget && total > project.budget && (
                  <small>Over by {money(total - project.budget)}</small>
                )}
              </span>
              <ChevronRight />
            </button>}
          </footer>
        </>
      )}
    </div>
    </>
  );
}
