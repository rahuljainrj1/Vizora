"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { WorkspaceSplitView } from "@/components/app/workspace-split-view";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { useDesigns, saveDesign } from "./design-storage";
import { cabinetFinishes } from "@/lib/product-assets/materials";
import { defaultFinishes, designSchema, designSetupSchema, editorHref, layoutLabel, layouts } from "./designs";
import { apiFetch } from "@/lib/client-api";
import { compressImage } from "@/lib/image-compression";
import { maxRoomPhotoBytes, maxRoomPhotos, roomPhotoTypes, type PhotoLayout } from "@/lib/kitchen-rendering/photo-layout";
import { KitchenThumbnail } from "./kitchen-thumbnail";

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
        <Button><Plus className="size-4" aria-hidden="true" />Create Design</Button>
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

export function DesignLibrary({ workspaceId, heading = "Projects" }: { workspaceId: string; heading?: string }) {
  const { designs, error } = useDesigns(workspaceId);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const matches = designs.filter(design => `${design.name} ${layoutLabel(design.layout)}`.toLowerCase().includes(query.trim().toLowerCase()));
  const selected = matches.find(design => design.id === selectedId);

  return (
    <div className="grid gap-3 px-4 py-5 sm:px-6 lg:px-8">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-accent">Workspace</p>
        <h2 className="text-2xl font-semibold tracking-tight sm:text-[28px]">{heading}</h2>
        <p className="mt-1 text-sm text-muted">Explore and refine saved kitchen concepts.</p>
      </div>
    </header>
    <WorkspaceSplitView
      listLabel="Saved kitchen designs"
      detailLabel={selected?.name ?? "Design overview"}
      listHidden={!designs.length}
      emptyDetail={
        <div className="space-y-4">
          <h2 className="text-lg font-semibold">Saved kitchen designs</h2>
          <p className="text-sm text-muted">Designs are saved in this browser.</p>
          {error ? <p role="alert" className="text-sm text-danger">Browser storage couldn’t be read. Sample designs are still available.</p> : null}
          <dl className="rounded-control border border-hairline bg-surface-soft p-4">
            <dt className="text-sm text-muted">Available designs</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums">{designs.length}</dd>
          </dl>
        </div>
      }
      list={
        <>
          <label className="sticky top-0 z-10 block border-b border-hairline bg-surface-soft p-3">
            <span className="sr-only">Search designs</span>
            <Search className="pointer-events-none absolute left-6 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <Input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search designs" className="pl-9" />
          </label>
          {matches.length ? (
            <ul className="divide-y divide-hairline">
              {matches.map(design => (
                <li key={design.id} className={design.id === selected?.id ? "bg-accent-soft" : "hover:bg-surface-card"}>
                  <button type="button" onClick={() => setSelectedId(current => current === design.id ? null : design.id)} aria-pressed={design.id === selected?.id}
                    className="block w-full px-4 py-3 text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus-ring">
                    <span className="block truncate text-sm font-semibold">{design.name}</span>
                    <span className="mt-1 block text-xs text-muted">{layoutLabel(design.layout)}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="p-4 text-sm text-muted">No matching designs.</p>}
        </>
      }
      detail={selected ? (
        <div className="space-y-4">
          <h2 className="break-words text-xl font-semibold">{selected.name}</h2>
          <p className="text-sm text-muted">{layoutLabel(selected.layout)} · {selected.catalogue?.cabinet ? "Catalogue cabinetry" : cabinetFinishes[selected.cabinet].label}</p>
          <div className="overflow-hidden rounded-control border border-hairline">
            <KitchenThumbnail design={selected} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <Link href={editorHref(selected.id)} aria-label={`Open ${selected.name}`}>
                Open design <ArrowUpRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
            <CreateDesign workspaceId={workspaceId} />
          </div>
        </div>
      ) : null}
    />
    </div>
  );
}
