"use client";

import { useState, type FormEvent } from "react";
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
import { designSchema, designSetupSchema, editorHref, layouts } from "./designs";
import { KitchenThumbnail } from "./kitchen-thumbnail";

export function CreateDesign({ workspaceId }: { workspaceId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const setup = designSetupSchema.safeParse({ name: formData.get("name"), layout: formData.get("layout") });
    if (!setup.success) {
      setError(setup.error.issues[0].message);
      return;
    }

    try {
      const id = crypto.randomUUID();
      saveDesign(workspaceId, designSchema.parse({ ...setup.data, id, cabinet: "oak", worktop: "quartz", floor: "limestone" }));
      router.push(editorHref(id));
      setOpen(false);
    } catch {
      setError("The design couldn’t be created. Check that browser storage is available and try again.");
    }
  }

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { setOpen(nextOpen); setError(""); }}>
      <DialogTrigger asChild>
        <Button><Plus className="size-4" aria-hidden="true" />Create Design</Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Create Design</DialogTitle>
          <DialogDescription>Choose a starting layout to open in the kitchen editor.</DialogDescription>
        </DialogHeader>
        <form onSubmit={create} className="grid gap-4 p-5 sm:p-6">
          <div className="grid gap-2">
            <Label htmlFor="design-name">Design name</Label>
            <Input id="design-name" name="name" required maxLength={80} placeholder="e.g. Kitchen with oak island" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="design-layout">Starting layout</Label>
            <Select id="design-layout" name="layout" defaultValue="corner">
              {Object.entries(layouts).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </Select>
          </div>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <Button type="submit" className="justify-self-end">Open editor</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DesignLibrary({ workspaceId }: { workspaceId: string }) {
  const { designs, error } = useDesigns(workspaceId);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const matches = designs.filter(design => `${design.name} ${layouts[design.layout]}`.toLowerCase().includes(query.trim().toLowerCase()));
  const selected = matches.find(design => design.id === selectedId);

  return (
    <WorkspaceSplitView
      listLabel="Saved kitchen designs"
      detailLabel={selected?.name ?? "Design overview"}
      listHidden={!designs.length}
      emptyDetail={
        <div className="space-y-4">
          <h2 className="text-lg font-semibold">Saved kitchen designs</h2>
          <p className="text-sm text-muted">Designs are saved in this browser.</p>
          {error ? <p role="alert" className="text-sm text-danger">Browser storage couldn’t be read. Sample designs are still available.</p> : null}
          <CreateDesign workspaceId={workspaceId} />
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
                    <span className="mt-1 block text-xs text-muted">{layouts[design.layout]}</span>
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
          <p className="text-sm text-muted">{layouts[selected.layout]} · {selected.catalogue?.cabinet ? "Catalogue cabinetry" : cabinetFinishes[selected.cabinet].label}</p>
          <div className="overflow-hidden rounded-control border border-hairline">
            <KitchenThumbnail design={selected} />
          </div>
          <Button asChild>
            <Link href={editorHref(selected.id)} aria-label={`Open ${selected.name}`}>
              Open design <ArrowUpRight className="size-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      ) : null}
    />
  );
}
