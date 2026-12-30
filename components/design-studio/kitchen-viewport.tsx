"use client";

import { PreviewLoader } from "../session/preview-loader";
import { ProductPhoto } from "./rail-picker";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  backsplashFinishes, cabinetFinishes, floorFinishes, wallFinish, worktopFinishes, type MaterialAsset,
} from "@/lib/product-assets/materials";
import { mountKitchen } from "@/lib/kitchen-rendering/viewport";
import { resolveSelection } from "./material-snapshots";
import { surfaceLabel, type CatalogueSelection, type FinishField, type KitchenDesign } from "./designs";
import styles from "./kitchen-scene.module.css";

type Status = "loading" | "ready" | "error" | "unavailable";

export function useCatalogueFinish(workspaceId: string, field: FinishField, reference: CatalogueSelection | undefined, retry: number) {
  const [result, setResult] = useState<{ reference: CatalogueSelection; retry: number; material: MaterialAsset | null }>();
  useEffect(() => {
    if (!reference) return;
    const controller = new AbortController();
    resolveSelection(workspaceId, field, reference, controller.signal).catch(() => null).then((material) => {
      if (!controller.signal.aborted) setResult({ reference, retry, material });
    });
    return () => controller.abort();
  }, [workspaceId, field, reference, retry]);

  if (!reference || result?.reference !== reference) return undefined;
  return result?.retry === retry || result?.material ? result?.material : undefined;
}

export default function KitchenViewport(props: { design: KitchenDesign; reset: number; workspaceId: string; poster?:string; capture?:(url:string|null)=>void; warm?:Partial<Record<FinishField,MaterialAsset|null>>[]; waiting?:boolean; overrides?:Partial<Record<FinishField,MaterialAsset|null>>; preview?: (url:string|null)=>void }) {
  const { design,workspaceId } = props;
  if (design.layout==="gallery" && design.railProduct?.photoOnly) {
    return <ProductPhoto key={design.railProduct.id} design={design} scope={workspaceId}/>;
  }
  return <RenderViewport {...props}/>;
}

function RenderViewport({ design, reset, workspaceId, poster, capture, warm, waiting, overrides, preview }: { design: KitchenDesign; reset: number; workspaceId: string; poster?:string; capture?:(url:string|null)=>void; warm?:Partial<Record<FinishField,MaterialAsset|null>>[]; waiting?:boolean; overrides?:Partial<Record<FinishField,MaterialAsset|null>>; preview?: (url:string|null)=>void }) {
  const {cabinet:co,worktop:wo,backsplash:bo,floor:fo,wall:wa}=overrides??{};
  const publicMaps=useMemo(()=>Object.fromEntries(Object.entries({cabinet:co,worktop:wo,backsplash:bo,floor:fo,wall:wa}).filter(([,asset])=>asset!==undefined)),[co,wo,bo,fo,wa]);
  const container = useRef<HTMLDivElement>(null);
  const renderer = useRef<ReturnType<typeof mountKitchen> | null>(null);
  const [painted,setPainted]=useState(false);
  const [status, setStatus] = useState<Status>("loading");
  const [failed, setFailed] = useState<string[]>([]);
  const [samples, setSamples] = useState<number | null>(null);
  const [reload, setReload] = useState(0);
  const [textureRetry, setTextureRetry] = useState(0);
  const { layout, railing, spare, room, cabinet, worktop, backsplash, floor, lighting, camera, catalogue } = design;
  const cabinetAsset = useCatalogueFinish(workspaceId, "cabinet", catalogue?.cabinet, textureRetry);
  const worktopAsset = useCatalogueFinish(workspaceId, "worktop", catalogue?.worktop, textureRetry);
  const backsplashAsset = useCatalogueFinish(workspaceId, "backsplash", catalogue?.backsplash, textureRetry);
  const floorAsset = useCatalogueFinish(workspaceId, "floor", catalogue?.floor, textureRetry);
  const wallAsset = useCatalogueFinish(workspaceId, "wall", catalogue?.wall, textureRetry);
  const lookup = [
    ["cabinet", cabinetAsset], ["worktop", worktopAsset], ["backsplash", backsplashAsset], ["floor", floorAsset], ["wall", wallAsset],
  ] as const;
  const latest=useRef<{maps:Partial<Record<FinishField,MaterialAsset|null>>;lighting:KitchenDesign["lighting"];camera:KitchenDesign["camera"]}>({maps:{},lighting,camera});
  const awaitingCatalogue = lookup.some(([field, asset]) => catalogue?.[field] && asset === undefined);
  const unavailable = lookup.filter(([field, asset]) => catalogue?.[field] && asset === null);

  useEffect(() => {
    // Avoid building a disposable WebGL scene during Strict Mode's probe mount.
    const start=requestAnimationFrame(()=>{
      try {
        setPainted(false);
        setStatus("loading");
        preview?.(null);
        const current = mountKitchen(container.current!, layout, (state: Status, labels: string[]) => {
          setStatus(state);
          setFailed(labels);
        }, room, railing, spare, preview, workspaceId==="public-preview",()=>setPainted(true));
        renderer.current = current;

      } catch {
        container.current?.replaceChildren();
        // WebGL can be unavailable or disabled on an otherwise supported browser.
        queueMicrotask(() => setStatus("unavailable"));
      }
      renderer.current?.assign(latest.current.maps);
      renderer.current?.setLighting(latest.current.lighting);
      renderer.current?.setView(latest.current.camera);
    });
    return ()=>{cancelAnimationFrame(start);renderer.current?.dispose();renderer.current=null;};
  }, [layout, railing, spare, room, reload, preview, workspaceId]);

  useEffect(() => {
    const maps={
      cabinet: catalogue?.cabinet ? cabinetAsset ?? null : cabinetFinishes[cabinet],
      worktop: catalogue?.worktop ? worktopAsset ?? null : worktopFinishes[worktop],
      backsplash: catalogue?.backsplash ? backsplashAsset ?? null : backsplashFinishes[backsplash],
      floor: catalogue?.floor ? floorAsset ?? null : floorFinishes[floor],
      wall: catalogue?.wall ? wallAsset ?? null : wallFinish,
      ...publicMaps,
    };
    latest.current.maps=maps;
    renderer.current?.assign(maps);
  }, [layout, railing, spare, room, reload, textureRetry, cabinet, worktop, backsplash, floor, catalogue, cabinetAsset, worktopAsset, backsplashAsset, floorAsset, wallAsset, publicMaps]);
  useEffect(() => { latest.current.lighting=lighting;renderer.current?.setLighting(lighting); }, [layout, railing, spare, room, reload, lighting]);
  useEffect(() => { latest.current.camera=camera;renderer.current?.setView(camera); }, [layout, railing, spare, room, reload, camera, reset]);

  useEffect(()=>{
    if(!painted||!warm||waiting)return;
    let release:(()=>void)|undefined;
    const timer=setTimeout(()=>{release=renderer.current?.warm(warm);},350);
    return ()=>{clearTimeout(timer);release?.();};
  },[warm,painted,waiting,layout,room,reload]);
  useEffect(()=>{
    if(capture&&painted&&!waiting&&status==="ready")return renderer.current?.capture(capture);
  },[capture,painted,status,waiting,layout,room,reload]);

  const missingFinishes = [
    ...failed,
    ...unavailable.map(([field]) => `saved catalogue finish for ${surfaceLabel(layout, field).toLowerCase()}`),
  ];

  return (
    <div className={styles.viewport}>
      {painted && status === "ready" && !waiting && !awaitingCatalogue && !unavailable.length && (
        <div className={styles.photo}>
          {samples === -1 && <span role="alert">Photo mode unavailable on this device</span>}
          {samples !== null && samples >= 0 && <span>{samples === 0 ? "Preparing…" : samples === 128 ? "Photo ready" : samples + " / 128 samples"}</span>}
          <button type="button" onClick={() => {
            if (samples !== null && samples >= 0) renderer.current?.stopPhoto();
            else void renderer.current?.photograph(setSamples);
          }}>{samples !== null && samples >= 0 ? "Back to 3D" : "Render photo"}</button>
        </div>
      )}
      <div ref={container} className={styles.canvas} />
      {poster&&(!painted||waiting||status==="loading")&&status!=="error"&&status!=="unavailable"&&
        <div className="pointer-events-none absolute inset-0 z-10 grid place-items-end justify-items-center bg-black">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={poster} className="absolute inset-0 h-full w-full object-contain" alt="Saved kitchen preview"/>
          <div className="relative m-3 rounded-control bg-canvas px-4 py-3">
            <PreviewLoader label={!painted?"Building the 3D view…":waiting?"Loading catalogue finishes…":"Applying finishes…"}/>
          </div>
        </div>}
      {!poster && !painted && workspaceId==="public-preview" && status!=="error" && status!=="unavailable" &&
        <PreviewLoader full label="Building the kitchen view…"/>}
      {!poster && (painted||workspaceId!=="public-preview") && (status==="loading"||((waiting||awaitingCatalogue)&&status==="ready")) &&
        <div className={workspaceId==="public-preview"?"pointer-events-none absolute bottom-3 left-1/2 w-max max-w-full -translate-x-1/2 rounded-control bg-canvas px-4 py-3":styles.status}><PreviewLoader label={waiting||awaitingCatalogue?"Getting catalogue finishes…":"Applying finishes…"}/></div>}
      {(status === "error" || status === "unavailable" || unavailable.length > 0) && (
        <div className={styles.status} role="alert">
          {status === "unavailable" ? "The 3D preview is unavailable." : `Couldn’t load ${missingFinishes.join(", ")}.`}
          {" "}
          <button type="button" className="font-semibold underline" onClick={() => {
            setStatus("loading");
            if (status === "unavailable") setReload((value) => value + 1);
            else setTextureRetry((value) => value + 1);
          }}>Retry</button>
        </div>
      )}
    </div>
  );
}
