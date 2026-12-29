"use client";
import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/client-api";
import { compressImage } from "@/lib/image-compression";
import {
  edges,
  spaces,
  resizeSpace,
  spaceSchema,
  type Space,
} from "@/lib/kitchen-rendering/space";
import { alignFloor, edgeConflicts, inspectLayout } from "./quality";
import { PlanReview } from "./plan-review";
import { footprint } from "../../../lib/kitchen-rendering/footprint";
import { catalog } from "./catalog";
import { startingProject } from "./starters";
import { OptionSelect } from "@/components/ui/option-select";
import { Button } from "@/components/ui/button";
import { fromSpace, money, type Project, type Choice } from "./catalog";
import { palettes, estimate, propose } from "./ideas";
import styles from "./showroom.module.css";
const angles = [
  "Front",
  "Left",
  "Right",
  "Back",
  "Top",
  "Detail",
  "Sketch",
  "Floor plan",
  "Brochure",
];
const opts = (labels: readonly string[]) =>
  labels.map((label) => ({ label, value: label }));
type Shot = { file: File; angle: string; mark?: string };
function Preview({ shot, update }: { shot: Shot; update: (s: Shot) => void }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const u = URL.createObjectURL(shot.file);
    queueMicrotask(() => setUrl(u));
    return () => URL.revokeObjectURL(u);
  }, [shot.file]);
  return (
    <button
      type="button"
      className="relative w-full"
      aria-label="Mark installation point"
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const x = Math.round((100 * (e.clientX - r.left)) / r.width),
          y = Math.round((100 * (e.clientY - r.top)) / r.height);
        update({ ...shot, mark: e.detail ? x + "% " + y + "%" : undefined });
      }}
    >
      {url && (
        // eslint-disable-next-line @next/next/no-img-element -- Temporary local preview.
        <img src={url} alt={shot.angle} className="w-full rounded-control" />
      )}
      {shot.mark && (
        <span
          className="absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-accent"
          style={{
            left: shot.mark.split(" ")[0],
            top: shot.mark.split(" ")[1],
          }}
        />
      )}
    </button>
  );
}
export function Planner({
  project,
  guest,
  apply,
  design,
}: {
  project: Project;
  guest: boolean;
  apply: (p: Project, sources?: File[]) => void;
  design: boolean;
}) {
  const [sample, setSample] = useState<Space["type"]>(
    project.space?.type ?? "Kitchen",
  );
  const [editing, setEditing] = useState(!!project.space);
  const [space, setSpace] = useState(project.space);
  const [type, setType] = useState<Space["type"]>(
    project.space?.type ?? "Balcony",
  );
  const [imported, setImported] = useState(false);
  const [adjusted, setAdjusted] = useState<number[]>([]);
  const [shots, setShots] = useState<Shot[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [budget, setBudget] = useState(String(project.budget ?? 250000));
  const [style, setStyle] = useState(0);
  const [measure, setMeasure] = useState(
    project.space
      ? [
          project.space.room.width,
          project.space.room.depth,
          project.space.room.height,
        ].map(String)
      : ["", "", ""],
  );
  const [ideas, setIdeas] = useState<{ label: string; project: Project }[]>([]);
  const [draft] = useState(project);
  const [result, setResult] = useState("Original");
  const missing = angles.filter((a) => !shots.some((s) => s.angle === a));
  function add(files: FileList | null) {
    if (!files) return;
    if (shots.length + files.length > 6) {
      setError("Choose up to six views.");
      return;
    }
    const incoming = Array.from(files);
    if (
      incoming.some(
        (f) => !["image/jpeg", "image/png", "image/webp"].includes(f.type),
      )
    ) {
      setError("Use JPEG, PNG or WebP.");
      return;
    }
    setError("");
    setShots([
      ...shots,
      ...incoming.map((file, i) => ({ file, angle: missing[i] ?? "Detail" })),
    ]);
  }
  async function analyze() {
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.set("space", type);
      form.set(
        "notes",
        JSON.stringify({
          views: shots.map(({ angle, mark }) => ({
            angle,
            installationPointFromTopLeft: mark,
          })),
          dimensionsMetres: measure,
        }),
      );
      for (const { file } of shots) {
        const image = await compressImage(file, 1440, 0.76);
        const small =
          image.size > 620000 ? await compressImage(file, 1024, 0.65) : image;
        if (small.size > 620000)
          throw Error("Use a smaller photo for " + file.name);
        form.append("photos", small);
      }
      const parsed = spaceSchema.parse(
        await apiFetch<Space>("/api/design-studio/photo-layout", {
          method: "POST",
          body: form,
        }),
      );
      const aligned = alignFloor(parsed);
      setAdjusted(aligned.adjusted);
      setImported(true);
      setSpace({
        ...aligned.space,
        sources: {
          width: measure[0]
            ? "Entered"
            : (parsed.sources?.width ?? "Estimated"),
          depth: measure[1]
            ? "Entered"
            : (parsed.sources?.depth ?? "Estimated"),
          height: measure[2]
            ? "Entered"
            : (parsed.sources?.height ?? "Estimated"),
        },
      });
      setMeasure(
        [parsed.room.width, parsed.room.depth, parsed.room.height].map(
          (v, i) => measure[i] || String(+v.toFixed(3)),
        ),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not analyse photos.");
    } finally {
      setBusy(false);
    }
  }
  async function generate() {
    setBusy(true);
    setError("");
    const base = { ...draft, supplier: undefined, budget: +budget };
    const variants = [
      { label: palettes[style], project: propose(base, style) },
      {
        label: palettes[(style + 1) % 4],
        project: propose(base, (style + 1) % 4),
      },
    ];
    if (!guest) {
      try {
        const items = await apiFetch<Choice[]>("/api/design-studio/ideas", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ project: base, style }),
        });
        variants.unshift({
          label: "AI · " + palettes[style],
          project: { ...base, items },
        });
      } catch {
        setError("AI unavailable. Showing local catalogue combinations.");
      }
    }
    setIdeas(variants);
    setBusy(false);
  }
  function review(s: Space) {
    setImported(false);
    setAdjusted([]);
    setEditing(false);
    setSpace(s);
    setType(s.type);
    setMeasure([s.room.width, s.room.depth, s.room.height].map(String));
    setError("");
  }
  const keys = ["width", "depth", "height"] as const;
  const fallback = editing ? "Estimated" : "Sample";
  const sources =
    space?.sources ??
    ({ width: fallback, depth: fallback, height: fallback } as const);
  const origin = (i: number) =>
    space && +measure[i] !== space.room[keys[i]] ? "Entered" : sources[keys[i]];
  function correctedSpace() {
    if (!space) return;
    try {
      return resizeSpace(
        {
          ...space,
          sources: { width: origin(0), depth: origin(1), height: origin(2) },
        },
        +measure[0],
        +measure[1],
        +measure[2],
      );
    } catch {
      return undefined;
    }
  }
  const corrected = correctedSpace();
  const runs = space ? footprint(corrected?.room ?? space.room).runs : [];
  const blocked = corrected ? edgeConflicts(corrected) : [];
  const warnings = corrected
    ? inspectLayout(corrected).slice(blocked.length)
    : [];
  const cost = estimate(project);
  const validBudget = Number.isFinite(+budget) && +budget > 0 && +budget <= 1e9;
  if (design)
    return (
      <>
        <label>
          Project budget (₹)
          <input
            className={styles.entry}
            type="number"
            min="1"
            value={budget}
            onChange={(e) => {
              setBudget(e.target.value);
              setIdeas([]);
            }}
          />
        </label>
        <OptionSelect
          label="Style"
          value={palettes[style]}
          options={opts(palettes)}
          onValueChange={(v) => {
            setStyle(palettes.indexOf(v));
            setIdeas([]);
          }}
        />
        <p>
          {result} · {money(cost)}
          {validBudget &&
            " · " +
              money(Math.abs(cost - Number(budget))) +
              (cost > +budget ? " over budget" : " remaining")}
        </p>
        <Button disabled={!validBudget || busy} onClick={generate}>
          {busy ? "Coordinating finishes…" : "Surprise me"}
        </Button>
        <Button
          variant="outline"
          disabled={!validBudget || busy}
          onClick={() => apply({ ...project, budget: +budget })}
        >
          Set budget
        </Button>
        {error && <p role="alert">{error}</p>}
        {ideas.length > 0 && (
          <>
            <p>
              Choose a design to preview. Dimensions stay fixed. If even the
              economy options exceed your budget, reduce the scope or raise the
              limit.
            </p>
            {[{ label: "Original", project: draft }, ...ideas].map((v) => (
              <button
                className={styles.row}
                key={v.label}
                onClick={() => {
                  apply({ ...v.project, budget: +budget });
                  setResult(v.label);
                }}
              >
                {v.label}
                <span>{money(estimate(v.project))}</span>
              </button>
            ))}
          </>
        )}
      </>
    );
  return (
    <>
      <h3>Sample spaces</h3>
      <div className="flex flex-wrap gap-2">
        <OptionSelect
          label="Sample space"
          value={sample}
          options={opts(spaces)}
          className="min-w-0 flex-1"
          onValueChange={(value) => setSample(value as Space["type"])}
        />
        <Button
          size="compact"
          onClick={() => {
            const next = startingProject(sample);
            if (next.space) review(next.space);
            else apply(next, []);
          }}
        >
          {sample === "Kitchen" ? "Open sample" : "Review sample"}
        </Button>
      </div>
      {space ? (
        <>
          <h3>{space.type} · Review estimate</h3>
          <p>{space.review}</p>
          <p>
            {space.room.parts.length} modelled parts. Check dimensions in
            metres. Corrections scale the entire space.
          </p>
          {["Width", "Depth", "Height"].map((label, i) => (
            <label key={label}>
              {label} (m) · {origin(i)}
              <input
                className={styles.entry}
                type="number"
                step=".01"
                value={measure[i]}
                onChange={(e) =>
                  setMeasure(
                    measure.map((v, j) => (i === j ? e.target.value : v)),
                  )
                }
              />
            </label>
          ))}
          {!!adjusted.length && (
            <p>
              Aligned parts {adjusted.join(", ")} to the floor. Their estimated
              gaps were 15 mm or less. Review their base heights below.
            </p>
          )}
          <PlanReview space={space} preview={corrected} update={setSpace} />
          {["Balcony", "Terrace"].includes(space.type) && (
            <>
              <h3>Exposed railing edges</h3>
              <p>
                Front faces away from the building. Only select clear, straight
                slab edges. Select each return and recess separately.
              </p>
              {edges
                .filter((e) => runs.some((r) => r.edge === e))
                .map((edge) => (
                  <label key={edge} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={space.edges.includes(edge)}
                      onChange={() =>
                        setSpace({
                          ...space,
                          edges: space.edges.includes(edge)
                            ? space.edges.filter((e) => e !== edge)
                            : [...space.edges, edge],
                        })
                      }
                    />
                    {edge} ·{" "}
                    {runs.find((r) => r.edge === edge)?.length.toFixed(2)} m
                  </label>
                ))}
            </>
          )}
          {!!warnings.length && (
            <details open>
              <summary>Review {warnings.length} possible conflicts</summary>
              {warnings.slice(0, 10).map((issue) => (
                <p key={issue}>{issue}</p>
              ))}
            </details>
          )}
          {blocked.length > 0 && (
            <p role="alert">
              Wall, glazing or doorway conflicts with{" "}
              {blocked.map((r) => r.edge).join(", ")}. Correct the plan or
              deselect the edge.
            </p>
          )}
          <Button
            disabled={!corrected || !!blocked.length}
            onClick={() => {
              if (!corrected) return;
              const next = fromSpace(corrected);
              if (
                editing &&
                project.space &&
                project.space.type === corrected.type &&
                project.space.room.parts.length ===
                  corrected.room.parts.length &&
                project.space.room.parts.every(
                  (p, i) => p.kind === corrected.room.parts[i].kind,
                )
              ) {
                const old = catalog(project.space);
                const products = catalog(corrected);
                next.items = products.map(
                  (p, i) =>
                    project.items[old.findIndex((o) => o.id === p.id)] ??
                    next.items[i],
                );
                next.name = project.name;
                next.budget = project.budget;
                next.extras = project.extras;
                if (project.supplier)
                  next.supplier = Object.fromEntries(
                    Object.entries(project.supplier).filter(([id]) =>
                      products.some((p) => p.id === id),
                    ),
                  );
              }
              apply(
                next,
                editing ? undefined : imported ? shots.map((s) => s.file) : [],
              );
            }}
          >
            Open 3D space
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setEditing(false);
              setSpace(undefined);
              setMeasure(["", "", ""]);
              setError("");
            }}
          >
            New photo set
          </Button>
        </>
      ) : guest ? (
        <p>Open Design Studio in your workspace to analyse personal photos.</p>
      ) : (
        <>
          <OptionSelect
            label="Space type"
            value={type}
            options={opts(spaces)}
            onValueChange={(v) => setType(v as Space["type"])}
          />
          <label
            className="cursor-pointer rounded-control border border-dashed border-current p-4 text-center"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              add(e.dataTransfer.files);
            }}
          >
            Drop or choose 1–6 photos, sketches or plans
            <input
              className="sr-only"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={(e) => {
                add(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
          <label className="cursor-pointer underline">
            Take a photo
            <input
              className="sr-only"
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => {
                add(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
          {missing.length > 0 && (
            <p>
              Try a {missing[0].toLowerCase()} view with overlapping corners and
              floor edges. Optional views: {missing.join(", ")}.
            </p>
          )}
          {shots.length > 0 && (
            <p>Tap a photo to mark the installation point.</p>
          )}
          {shots.map((s, i) => {
            const update = (v: Shot) =>
              setShots(shots.map((x, j) => (j === i ? v : x)));
            return (
              <div key={i} className="grid gap-2">
                <Preview shot={s} update={update} />
                <OptionSelect
                  label={"View " + (i + 1)}
                  value={s.angle}
                  options={opts(angles)}
                  onValueChange={(angle) => update({ ...s, angle })}
                />
                <div className="flex justify-between">
                  <label className="cursor-pointer underline">
                    Replace
                    <input
                      type="file"
                      className="sr-only"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) update({ file, angle: s.angle });
                      }}
                    />
                  </label>
                  <button
                    onClick={() => setShots(shots.filter((x) => x !== s))}
                  >
                    Remove
                  </button>
                </div>
              </div>
            );
          })}
          {["Width", "Depth", "Height"].map((label, i) => (
            <input
              key={label}
              aria-label={label}
              className={styles.entry}
              type="number"
              step=".01"
              placeholder={label + " (m), optional"}
              value={measure[i]}
              onChange={(e) =>
                setMeasure(
                  measure.map((v, j) => (i === j ? e.target.value : v)),
                )
              }
            />
          ))}
          <p>
            Photos go to OpenAI together for an estimated 3D layout. Use images
            you have permission to share. Measurements need confirmation.
          </p>
          <Button disabled={!shots.length || busy} onClick={analyze}>
            {busy ? "Analysing views…" : "Analyse photos"}
          </Button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  );
}
