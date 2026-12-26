"use client";

import { ProductPhoto } from "./rail-picker";
import { useEffect, useRef, useState } from "react";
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

export default function KitchenViewport(props: { design: KitchenDesign; reset: number; workspaceId: string; preview?: (url:string|null)=>void }) {
  const { design,workspaceId } = props;
  if (design.layout==="gallery" && design.railProduct?.photoOnly) {
    return <ProductPhoto key={design.railProduct.id} design={design} scope={workspaceId}/>;
  }
  return <RenderViewport {...props}/>;
}

function RenderViewport({ design, reset, workspaceId, preview }: { design: KitchenDesign; reset: number; workspaceId: string; preview?: (url:string|null)=>void }) {
  const container = useRef<HTMLDivElement>(null);
  const renderer = useRef<ReturnType<typeof mountKitchen> | null>(null);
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
  const awaitingCatalogue = lookup.some(([field, asset]) => catalogue?.[field] && asset === undefined);
  const unavailable = lookup.filter(([field, asset]) => catalogue?.[field] && asset === null);

  useEffect(() => {
    try {
      preview?.(null);
      const current = mountKitchen(container.current!, layout, (state: Status, labels: string[]) => {
        setStatus(state);
        setFailed(labels);
      }, room, railing, spare, preview);
      renderer.current = current;
      return () => {
        renderer.current = null;
        current.dispose();
      };
    } catch {
      container.current?.replaceChildren();
      // WebGL can be unavailable or disabled on an otherwise supported browser.
      queueMicrotask(() => setStatus("unavailable"));
    }
  }, [layout, railing, spare, room, reload, preview]);

  useEffect(() => {
    renderer.current?.assign({
      cabinet: catalogue?.cabinet ? cabinetAsset ?? null : cabinetFinishes[cabinet],
      worktop: catalogue?.worktop ? worktopAsset ?? null : worktopFinishes[worktop],
      backsplash: catalogue?.backsplash ? backsplashAsset ?? null : backsplashFinishes[backsplash],
      floor: catalogue?.floor ? floorAsset ?? null : floorFinishes[floor],
      wall: catalogue?.wall ? wallAsset ?? null : wallFinish,
    });
  }, [layout, railing, spare, room, reload, textureRetry, cabinet, worktop, backsplash, floor, catalogue, cabinetAsset, worktopAsset, backsplashAsset, floorAsset, wallAsset]);
  useEffect(() => { renderer.current?.setLighting(lighting); }, [layout, railing, spare, room, reload, lighting]);
  useEffect(() => { renderer.current?.setView(camera); }, [layout, railing, spare, room, reload, camera, reset]);

  const missingFinishes = [
    ...failed,
    ...unavailable.map(([field]) => `saved catalogue finish for ${surfaceLabel(layout, field).toLowerCase()}`),
  ];

  return (
    <div className={styles.viewport}>
      {status === "ready" && !awaitingCatalogue && !unavailable.length && (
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
      {(status === "loading" || (awaitingCatalogue && status === "ready")) &&
        <span className={styles.status} role="status">Loading finishes…</span>}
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
