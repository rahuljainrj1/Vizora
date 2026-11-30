"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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

  return (
    <section aria-labelledby="saved-designs" className="space-y-4">
      <div>
        <h2 id="saved-designs" className="text-lg font-semibold text-ink">Saved kitchen designs</h2>
        <p className="mt-1 text-sm text-muted">Designs are saved in this browser.</p>
      </div>
      {error && <p role="alert" className="text-sm text-danger">Browser storage couldn’t be read. Sample designs are still available.</p>}
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {designs.map((design) => (
          <li key={design.id}>
            <Card className="h-full overflow-hidden">
              <KitchenThumbnail design={design} />
              <CardHeader>
                <CardTitle className="break-words">{design.name}</CardTitle>
                <CardDescription>{layouts[design.layout]} · {design.catalogue?.cabinet ? "Catalogue cabinetry" : cabinetFinishes[design.cabinet].label}</CardDescription>
              </CardHeader>
              <CardContent>
                <Button asChild variant="outline" size="sm">
                  <Link href={editorHref(design.id)} aria-label={`Open ${design.name}`}>
                    Open design <ArrowUpRight className="size-4" aria-hidden="true" />
                  </Link>
                </Button>
              </CardContent>
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}
