"use client";

import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowUpRight, Grid2X2, List, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { useDesigns, saveDesign } from "./design-storage";
import { cabinetFinishes } from "@/lib/product-assets/materials";
import { defaultFinishes, designSchema, designSetupSchema, editorHref, layoutLabel, layouts } from "./designs";
import { apiFetch } from "@/lib/client-api";
import { compressImage } from "@/lib/image-compression";
import { maxRoomPhotoBytes, maxRoomPhotos, roomPhotoTypes, type PhotoLayout } from "@/lib/kitchen-rendering/photo-layout";
import { KitchenThumbnail } from "./kitchen-thumbnail";

// Same tokens as the Vizora catalogue.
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
} as CSSProperties;

const btnBase = "inline-flex h-[34px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[30px] px-3.5 text-[12.5px] font-medium transition-[background-color,border-color] duration-150 motion-reduce:transition-none disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-3.5";
const btnAccent = `${btnBase} bg-[var(--accent-tan)] text-white hover:bg-[var(--accent-tan-hover)]`;
const btnSecondary = `${btnBase} border border-[var(--border-input)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-chip)]`;

export function CreateDesign({ workspaceId }: { workspaceId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");

  const [fromPhotos, setFromPhotos] = useState(true);
  const [generating, setGenerating] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.current) return;
    setError("");
    const formData = new FormData(event.currentTarget);
    const setup = designSetupSchema.safeParse({
      name: formData.get("name"),
      layout: fromPhotos ? "photos" : formData.get("layout"),
    });
    if (!setup.success) {
      setError(setup.error.issues[0].message);
      return;
    }

    let photoLayout: PhotoLayout | undefined;
    if (fromPhotos) {
      const photos = formData.getAll("photos").filter((file): file is File => file instanceof File && file.size > 0);
      if (!photos.length || photos.length > maxRoomPhotos || photos.some((file) => !roomPhotoTypes.includes(file.type))) {
        setError("Choose 1–4 JPEG, PNG, or WebP photos of the same kitchen.");
        return;
      }

      const controller = new AbortController();
      request.current = controller;
      setGenerating(true);
      try {
        const upload = new FormData();
        for (const photo of photos) {
          const compressed = await compressImage(photo, 1600, 0.8).catch(() => null);
          if (controller.signal.aborted) return;
          if (!compressed || compressed.size > maxRoomPhotoBytes) {
            throw new Error(`“${photo.name}” couldn’t be prepared. Try a smaller JPEG, PNG, or WebP photo.`);
          }
          upload.append("photos", compressed);
        }
        photoLayout = await apiFetch<PhotoLayout>("/api/design-studio/photo-layout", {
          method: "POST", body: upload, signal: controller.signal,
        });
        if (controller.signal.aborted) return;
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Photo generation failed. Try again.");
        return;
      } finally {
        if (request.current === controller) {
          request.current = null;
          setGenerating(false);
        }
      }
    }

    try {
      const id = crypto.randomUUID();
      saveDesign(workspaceId, designSchema.parse({ ...setup.data, ...defaultFinishes, ...photoLayout?.finishes, id, room: photoLayout?.room }));
      router.push(editorHref(id));
      setOpen(false);
    } catch {
      setError("The design couldn’t be saved. Check that browser storage is available and try again.");
    }
  }

  function changeOpen(nextOpen: boolean) {
    if (!nextOpen) {
      request.current?.abort();
      request.current = null;
      setGenerating(false);
      setFromPhotos(true);
    }
    setOpen(nextOpen);
    setError("");
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <button type="button" className={btnAccent}><Plus aria-hidden="true" />Create Design</button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Create Design</DialogTitle>
          <DialogDescription>Upload kitchen photos to generate an estimated 3D layout, or start from a preset.</DialogDescription>
        </DialogHeader>
        <form onSubmit={create} className="grid gap-4 p-5 sm:p-6">
          <div className="grid gap-2">
            <Label htmlFor="design-name">Design name</Label>
            <Input id="design-name" name="name" disabled={generating} required maxLength={80} placeholder="e.g. Kitchen with oak island" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="design-source">Start from</Label>
            <Select id="design-source" disabled={generating} value={fromPhotos ? "photos" : "preset"} onChange={(event) => {
              setFromPhotos(event.target.value === "photos");
              setError("");
            }}>
              <option value="photos">Kitchen photos</option>
              <option value="preset">Preset layout</option>
            </Select>
          </div>
          {fromPhotos ? <div className="grid gap-2">
            <Label htmlFor="design-photos">Kitchen photos</Label>
            <Input id="design-photos" name="photos" type="file" multiple required disabled={generating}
              accept={roomPhotoTypes.join(",")} aria-describedby="design-photo-help" />
            <p id="design-photo-help" className="text-sm text-muted">
              Add up to 4 JPEG, PNG, or WebP photos of the same kitchen. Include different angles for a better estimate. Photos are sent to OpenAI for analysis.
            </p>
          </div> : <div className="grid gap-2">
            <Label htmlFor="design-layout">Starting layout</Label>
            <Select id="design-layout" name="layout" defaultValue="corner">
              {Object.entries(layouts).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </Select>
          </div>}
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          {generating && <p role="status" className="text-sm text-muted">Estimating the room and fixture positions…</p>}
          <Button type="submit" disabled={generating} className="justify-self-end">
            {fromPhotos ? "Generate 3D layout" : "Open editor"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type Design = ReturnType<typeof useDesigns>["designs"][number];
const cabinetryLabel = (design: Design) => design.catalogue?.cabinet ? "Catalogue cabinetry" : cabinetFinishes[design.cabinet].label;

export function DesignLibrary({ workspaceId, heading = "Projects" }: { workspaceId: string; heading?: string }) {
  const { designs, error } = useDesigns(workspaceId);
  const [query, setQuery] = useState("");
  const [layout, setLayout] = useState<"table" | "grid">("table");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const needle = query.trim().toLowerCase();
  const matches = designs.filter(design => `${design.name} ${layoutLabel(design.layout)}`.toLowerCase().includes(needle));
  // Derived from all designs, not matches, so typing in search doesn't yank the open panel away.
  const selected = designs.find(design => design.id === selectedId) ?? null;

  function select(id: string) {
    if (document.activeElement instanceof HTMLElement) opener.current = document.activeElement;
    setSelectedId(current => current === id ? null : id);
  }

  return (
    <div style={vizoraTokens}
      className="min-h-[calc(100dvh-3.75rem)] bg-[var(--bg-page)] text-[13px] leading-[1.45] text-[var(--ink-dashboard)]">
      <header className="flex flex-wrap items-end justify-between gap-4 px-6 pt-5 pb-[18px] max-[820px]:px-3.5 max-[820px]:pt-4">
        <div>
          <h2 className="text-xl leading-[1.25] font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">{heading}</h2>
          <p className="mt-0.5 text-[12.5px] text-[var(--ink-secondary)]">Explore and refine saved kitchen concepts.</p>
        </div>
        <CreateDesign workspaceId={workspaceId} />
      </header>

      {error ? <p role="alert" className="mx-6 mb-3 rounded-lg border border-[#f0c8c8] bg-[#fde8e8] px-3 py-2 text-xs text-[#b04a4a] max-[820px]:mx-3.5">
        Browser storage couldn’t be read. Sample designs are still available.
      </p> : null}

      <div className="@container min-w-0 px-6 pb-9 max-[820px]:px-3.5 max-[820px]:pb-7">
        <section aria-label="Saved kitchen designs" className="overflow-hidden rounded-[14px] border border-[var(--border-card)] bg-[var(--bg-surface)]">
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--border-rule)] px-4 py-2.5">
            <span className="text-xs tabular-nums text-[var(--ink-muted)]" aria-live="polite">
              {matches.length} {matches.length === 1 ? "design" : "designs"}
            </span>
            <div className="flex items-center gap-2">
              <input ref={search} type="search" aria-label="Search designs" maxLength={120} value={query} placeholder="Search designs..."
                onChange={event => setQuery(event.target.value)}
                className="h-[30px] w-[190px] rounded-[20px] border border-[var(--border-input)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--ink-primary)] outline-none placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-tan)]" />
              <div role="group" aria-label="Design view" className="flex shrink-0 gap-0.5">
                {([["table", "List view", List], ["grid", "Grid view", Grid2X2]] as const).map(([value, label, Icon]) =>
                  <button key={value} type="button" aria-label={label} aria-pressed={layout === value} onClick={() => setLayout(value)}
                    className={cn("inline-flex size-[30px] items-center justify-center rounded-lg transition-colors duration-150 motion-reduce:transition-none hover:bg-[var(--bg-chip)] hover:text-[var(--ink-primary)]",
                      layout === value ? "bg-[var(--bg-chip)] text-[var(--ink-primary)]" : "text-[var(--ink-secondary)]")}>
                    <Icon size={16} aria-hidden="true" />
                  </button>)}
              </div>
            </div>
          </div>

          {!matches.length ? <div className="px-5 py-12 text-center">
            <p className="text-[13px] font-semibold text-[var(--ink-primary)]">{designs.length ? "No matching designs" : "No designs yet"}</p>
            <p className="mt-1 text-[12px] text-[var(--ink-muted)]">
              {designs.length ? "Change your search to see more results." : "Create a design from kitchen photos or a preset layout. Designs are saved in this browser."}
            </p>
            {designs.length > 0 && query && <button type="button" className={cn(btnSecondary, "mt-4")} onClick={() => setQuery("")}>Clear search</button>}
          </div> : layout === "grid" ? (
            <ul className="grid grid-cols-2 gap-3 p-4 @lg:gap-4 @3xl:grid-cols-3">
              {matches.map(design => {
                const active = design.id === selected?.id;
                return <li key={design.id} className="min-w-0">
                  <button type="button" aria-label={design.name} aria-expanded={active}
                    aria-controls={active ? "design-preview" : undefined} onClick={() => select(design.id)}
                    className={cn("group flex h-full w-full flex-col overflow-hidden rounded-[14px] border bg-[var(--bg-surface)] text-left transition-colors hover:border-[var(--border-input)] focus-visible:outline-2 focus-visible:outline-focus-ring motion-reduce:transition-none",
                      active ? "border-[var(--accent-tan)] ring-1 ring-[var(--accent-tan)]" : "border-[var(--border-card)]")}>
                    <span className="block aspect-[4/3] w-full shrink-0 overflow-hidden bg-[var(--bg-avatar)]"><KitchenThumbnail design={design} /></span>
                    <span className="grid content-start gap-1 p-3 @lg:p-4">
                      <span className="block truncate text-xs text-[var(--ink-muted)]">{layoutLabel(design.layout)}</span>
                      <span className="line-clamp-2 break-words text-sm font-semibold leading-snug text-[var(--ink-primary)] group-hover:underline">{design.name}</span>
                      <span className="block truncate text-xs text-[var(--ink-secondary)]">{cabinetryLabel(design)}</span>
                    </span>
                  </button>
                </li>;
              })}
            </ul>
          ) : (
            <div className="w-full overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr>{["Design", "Layout", "Cabinetry"].map(heading =>
                    <th key={heading} scope="col" className="border-b border-[var(--border-rule)] bg-[var(--bg-chip)] px-3.5 py-[9px] text-[11px] font-semibold whitespace-nowrap text-[var(--ink-muted)] select-none">{heading}</th>)}
                  </tr>
                </thead>
                <tbody>{matches.map(design => {
                  const active = design.id === selected?.id;
                  const cell = "border-b border-[var(--border-rule)] px-3.5 py-[11px] align-middle text-[13px]";
                  return <tr key={design.id}
                    onClick={event => { if (!(event.target as HTMLElement).closest("button,a")) select(design.id); }}
                    className={cn("cursor-pointer transition-colors duration-[120ms] motion-reduce:transition-none hover:bg-[var(--bg-row-selected)] [&:last-child>td]:border-b-0 [&:last-child>th]:border-b-0",
                      active && "bg-[var(--bg-row-selected)]")}>
                    <th scope="row" className={cn(cell, "font-normal")}>
                      <button type="button" aria-expanded={active} aria-controls={active ? "design-preview" : undefined} onClick={() => select(design.id)}
                        className="block text-left font-semibold break-words text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-focus-ring">{design.name}</button>
                    </th>
                    <td className={cn(cell, "text-[var(--ink-secondary)]")}>{layoutLabel(design.layout)}</td>
                    <td className={cell}>{cabinetryLabel(design)}</td>
                  </tr>;
                })}</tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <Sheet open={Boolean(selected)} onOpenChange={open => { if (!open) setSelectedId(null); }}>
        <SheetContent side="right"
          className="flex h-dvh w-full max-w-none flex-col gap-0 border-0 bg-[var(--bg-page)] p-0 sm:w-[min(36rem,90vw)] sm:max-w-none"
          overlayClassName="bg-[rgba(17,17,17,0.28)]"
          closeClassName="hidden"
          style={vizoraTokens}
          onCloseAutoFocus={event => {
            event.preventDefault();
            if (opener.current?.isConnected && opener.current !== document.body) opener.current.focus();
            else search.current?.focus();
          }}>
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border-rule)] bg-[var(--bg-page)] p-3">
            <button type="button" className={btnSecondary} onClick={() => setSelectedId(null)}>
              <ArrowLeft aria-hidden="true" /> Back to designs
            </button>
            <SheetTitle className="sr-only">Design preview</SheetTitle>
            <SheetDescription className="sr-only">{selected?.name ?? "Design preview"}</SheetDescription>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {selected && <aside id="design-preview" aria-label="Design preview" className="@container grid min-w-0 content-start gap-5 text-[13px] leading-[1.45] text-[var(--ink-dashboard)] sm:p-2">
              <header className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-muted)]">Design preview</p>
                <p className="mt-0.5 truncate text-xs text-[var(--ink-secondary)]">{layoutLabel(selected.layout)}</p>
              </header>

              <div className="aspect-[4/3] overflow-hidden rounded-[16px] border border-[var(--border-card)] bg-[var(--bg-avatar)] shadow-[0_12px_32px_rgba(17,17,17,0.06)]">
                <KitchenThumbnail design={selected} />
              </div>

              <section className="grid gap-3 rounded-[14px] border border-[var(--border-card)] bg-[var(--bg-surface)] p-4 shadow-[0_4px_16px_rgba(17,17,17,0.03)]">
                <h2 className="break-words text-xl font-semibold leading-tight tracking-[-0.025em] text-[var(--ink-primary)] @lg:text-2xl">{selected.name}</h2>
                <dl className="grid grid-cols-2 gap-3 border-t border-[var(--border-rule)] pt-3">
                  <div className="min-w-0"><dt className="text-[11px] text-[var(--ink-muted)]">Layout</dt><dd className="mt-0.5 break-words text-xs font-medium text-[var(--ink-primary)]">{layoutLabel(selected.layout)}</dd></div>
                  <div className="min-w-0"><dt className="text-[11px] text-[var(--ink-muted)]">Cabinetry</dt><dd className="mt-0.5 break-words text-xs font-medium text-[var(--ink-primary)]">{cabinetryLabel(selected)}</dd></div>
                </dl>
              </section>

              <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--border-rule)] pt-4">
                <Link href={editorHref(selected.id)} aria-label={`Open ${selected.name}`} className={btnAccent}>
                  Open design <ArrowUpRight aria-hidden="true" />
                </Link>
              </div>
            </aside>}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}