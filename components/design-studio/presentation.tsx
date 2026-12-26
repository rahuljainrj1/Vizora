"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Pencil, ChevronLeft, Maximize2, Minimize2 } from "lucide-react";
import {
  viewLabels, surfaceLabel,
  cameraSchema,
  finishFields,
  finishGroups,
  layoutLabel,
  studioHref,
  type FinishField,
  type KitchenDesign,
} from "./designs";
import KitchenViewport, { useCatalogueFinish } from "./kitchen-viewport";
import styles from "./presentation.module.css";

type Props = { design: KitchenDesign; workspaceId: string; edit: () => void };

function Sample({ design, workspaceId, field }: Omit<Props, "edit"> & { field: FinishField }) {
  const selected = design.catalogue?.[field];
  const saved = useCatalogueFinish(workspaceId, field, selected, 0);
  const group = finishGroups[field];
  const defaults = group.finishes as Record<
    string,
    { label: string; maps: { albedo: string }; tint?: string }
  >;
  const asset = selected ? saved : defaults[design[field]];
  const snapshot = selected?.snapshot;
  return (
    <li className={styles.sample}>
      <span
        aria-hidden="true"
        className={styles.chip}
        style={{
          backgroundImage: asset ? `url("${asset.maps.albedo}")` : undefined,
          backgroundColor: asset?.tint,
          backgroundBlendMode: asset?.tint ? "multiply" : undefined,
        }}
      />
      <div>
        <span className="text-caption text-[var(--ink-secondary)]">{surfaceLabel(design.layout, field)}</span>
        <p className="text-label font-medium">
          {snapshot?.name ?? asset?.label ?? (saved === null ? "Unavailable" : "Loading…")}
        </p>
        {snapshot && (
          <p className="text-caption text-[var(--ink-secondary)]">
            {[snapshot.variant, snapshot.sku].filter(Boolean).join(" · ")}
          </p>
        )}
      </div>
    </li>
  );
}

export default function Presentation({ design, workspaceId, edit }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [expanded, setExpanded] = useState(false);
  const views = cameraSchema.options;
  const [index, setIndex] = useState(() => views.indexOf(design.camera));
  const move = (step: number) => setIndex((i) => (i + step + views.length) % views.length);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    element.querySelector("h1")?.focus({ preventScroll: true });
    return () => element.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className={styles.spread}
      data-expanded={expanded}
      aria-label={design.name}
      onCancel={(event) => {
        if (expanded) {
          event.preventDefault();
          setExpanded(false);
        } else edit();
      }}
      onKeyDown={(e) => {
        if (e.target instanceof HTMLCanvasElement) return;
        if (e.key === "ArrowRight") move(1);
        if (e.key === "ArrowLeft") move(-1);
      }}
    >
      <header className={styles.header}>
        <Link href={studioHref} className={styles.action}>
          <ChevronLeft size={16} />
          Design Studio
        </Link>
        <button
          type="button"
          aria-label={expanded ? "Show material palette" : "Expand scene"}
          title={expanded ? "Show material palette" : "Expand scene"}
          className={styles.expand}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
        </button>
        <button type="button" onClick={edit} className={styles.action}>
          <Pencil size={14} />
          Edit design
        </button>
      </header>
      <section aria-label="Kitchen preview" className={styles.scene}>
        <KitchenViewport workspaceId={workspaceId} design={{ ...design, camera: views[index] }} reset={0} />
      </section>
      <nav aria-label={design.layout === "gallery" ? "Railing views" : "Kitchen views"} className={styles.views}>
        <button aria-label="Previous view" onClick={() => move(-1)}>
          <ArrowLeft size={20} />
        </button>
        <span aria-live="polite" className="text-detail">
          <span className={styles.number}>
            {String(index + 1).padStart(2, "0")} / {String(views.length).padStart(2, "0")}
          </span>
          {viewLabels(design.layout, design.spare)[views[index]]}
        </span>
        <button aria-label="Next view" onClick={() => move(1)}>
          <ArrowRight size={20} />
        </button>
      </nav>
      <section hidden={expanded} className={styles.copy}>
        <p className={styles.kicker}>{layoutLabel(design.layout)}{design.layout === "gallery" && " · " + (design.spare || design.railing || "CBP-01")}</p>
        <h1 tabIndex={-1}>{design.name}</h1>
        <h2 className={styles.kicker}>Material palette</h2>
        <ul>
          {finishFields.map((field) => (
            <Sample key={field} field={field} design={design} workspaceId={workspaceId} />
          ))}
        </ul>
      </section>
    </dialog>
  );
}
