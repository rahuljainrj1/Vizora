"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, RotateCcw, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { saveDesign, useDesigns } from "./design-storage";
import {
  cabinetFinishes, designSchema, floorFinishes, layouts, studioHref, worktopFinishes,
  type KitchenDesign,
} from "./designs";
import { KitchenScene } from "./kitchen-scene";

const defaultAngle = -28;
const finishGroups = [
  { field: "cabinet", label: "Cabinets", finishes: cabinetFinishes },
  { field: "worktop", label: "Worktop", finishes: worktopFinishes },
  { field: "floor", label: "Floor", finishes: floorFinishes },
] as const;

export function DesignEditor({ workspaceId, id }: { workspaceId: string; id: string }) {
  const { designs, loading, error } = useDesigns(workspaceId);
  const design = designs.find((item) => item.id === id);

  if (!loading && design) return <KitchenEditor initialDesign={design} workspaceId={workspaceId} />;

  return (
    <section className="grid min-h-[calc(100dvh-7rem)] place-content-center gap-4 bg-canvas p-6 text-center text-ink">
      <h1 className="text-2xl font-semibold">
        {loading ? "Loading design…" : "Design unavailable"}
      </h1>
      {!loading && (
        <p className="text-sm text-muted">
          {error ? "Browser storage couldn’t be read." : "This design isn’t saved in this browser."}
        </p>
      )}
      <Button asChild variant="outline" className="justify-self-center">
        <Link href={studioHref}>Back to Design Studio</Link>
      </Button>
    </section>
  );
}

function KitchenEditor({ initialDesign, workspaceId }: { initialDesign: KitchenDesign; workspaceId: string }) {
  const [design, setDesign] = useState(initialDesign);
  const [angle, setAngle] = useState(defaultAngle);
  const [feedback, setFeedback] = useState<{ message: string; error: boolean } | null>(null);

  function updateDesign(values: Partial<KitchenDesign>) {
    setDesign((current) => ({ ...current, ...values }));
    setFeedback(null);
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = designSchema.safeParse(design);
    if (!result.success) {
      setFeedback({ message: result.error.issues[0].message, error: true });
      return;
    }

    try {
      saveDesign(workspaceId, result.data);
      setDesign(result.data);
      setFeedback({ message: "Saved in this browser.", error: false });
    } catch {
      setFeedback({ message: "The design couldn’t be saved. Check that browser storage is available.", error: true });
    }
  }

  return (
    <section className="flex min-h-[calc(100dvh-7rem)] flex-col bg-canvas text-ink lg:h-[calc(100dvh-7rem)]">
      <header className="sticky top-[calc(4rem+env(safe-area-inset-top))] z-10 flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-hairline bg-surface-soft px-4 py-3 sm:px-6">
        <div className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-2">
          <Button asChild variant="outline" size="sm">
            <Link href={studioHref}><ArrowLeft className="size-4" aria-hidden="true" /> Design Studio</Link>
          </Button>
          <h1 className="text-lg font-semibold tracking-tight">Kitchen editor</h1>
        </div>
        <Button form="kitchen-design" type="submit">Save design</Button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <section aria-label="Kitchen preview" className="relative h-[50dvh] min-h-[19rem] shrink-0 lg:h-auto lg:flex-1">
          <KitchenScene design={design} angle={angle} />
          <div className="absolute inset-x-3 bottom-3 flex justify-center gap-2" aria-label="View controls" role="group">
            <Button title="Rotate left" aria-label="Rotate left" variant="outline" size="icon" disabled={angle <= -65} onClick={() => setAngle(Math.max(-65, angle - 15))}>
              <RotateCcw className="size-4" aria-hidden="true" />
            </Button>
            <Button variant="outline" size="sm" onClick={() => setAngle(defaultAngle)}>Reset view</Button>
            <Button title="Rotate right" aria-label="Rotate right" variant="outline" size="icon" disabled={angle >= 55} onClick={() => setAngle(Math.min(55, angle + 15))}>
              <RotateCw className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </section>

        <form id="kitchen-design" onSubmit={save} className="flex shrink-0 flex-col gap-5 border-t border-hairline bg-surface-soft p-5 lg:w-80 lg:overflow-y-auto lg:border-l lg:border-t-0">
          <div className="grid gap-2">
            <Label htmlFor="kitchen-name">Design name</Label>
            <Input id="kitchen-name" required maxLength={80} value={design.name} onChange={(event) => updateDesign({ name: event.target.value })} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="kitchen-layout">Layout</Label>
            <Select id="kitchen-layout" value={design.layout} onChange={(event) => updateDesign({ layout: event.target.value as KitchenDesign["layout"] })}>
              {Object.entries(layouts).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </Select>
          </div>
          <div className="grid gap-4 border-t border-hairline pt-4">
            <h2 className="text-sm font-semibold">Sample finishes</h2>
            {finishGroups.map(({ field, label, finishes }) => (
              <fieldset key={field}>
                <legend className="mb-2 text-sm text-body">{label}</legend>
                <div className="grid gap-1.5">
                  {Object.entries(finishes).map(([id, finish]) => (
                    <label key={id} className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-control border border-hairline px-3 text-sm has-checked:border-accent has-checked:bg-accent-soft">
                      <input type="radio" name={field} value={id} checked={design[field] === id} onChange={() => updateDesign({ [field]: id })} className="accent-accent" />
                      <span aria-hidden="true" className="size-4 rounded-full border border-black/15" style={{ backgroundColor: finish.color }} />
                      {finish.label}
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
          {feedback && (
            <p role={feedback.error ? "alert" : "status"} className={`text-sm ${feedback.error ? "text-danger" : "text-muted"}`}>
              {feedback.message}
            </p>
          )}
        </form>
      </div>
    </section>
  );
}
