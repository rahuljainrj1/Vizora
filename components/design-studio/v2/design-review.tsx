"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import type { mount } from "./scene";
import type { Project } from "./catalog";
import { inspectLayout, reviewViews, type ReviewImage } from "./quality";
import styles from "./showroom.module.css";

type Props = {
  project: Project;
  scene: RefObject<ReturnType<typeof mount> | null>;
  references: File[];
  edit: () => void;
  settings: () => void;
  waiting: boolean;
};

function Reference({ file }: { file: File }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const src = URL.createObjectURL(file);
    queueMicrotask(() => setUrl(src));
    return () => URL.revokeObjectURL(src);
  }, [file]);
  // The reference stays in memory. Never send a customer image to an optimizer.
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt="Reference for visual comparison"
      className="aspect-video w-full rounded-control object-contain"
    />
  ) : null;
}

export function DesignReview({
  project,
  scene,
  references,
  edit,
  settings,
  waiting,
}: Props) {
  const preview = useRef<HTMLDivElement>(null);
  function showPreview() {
    requestAnimationFrame(()=>preview.current?.scrollIntoView({block:"nearest"}));
  }
  const [images, setImages] = useState<ReviewImage[]>([]);
  const [meshIssues, setMeshIssues] = useState<string[]>([]);
  const [state, setState] = useState<"running" | "done" | "failed">("running");
  const [attempt, setAttempt] = useState(0);
  const [active, setActive] = useState(0);
  const [reference, setReference] = useState(0);
  const [local, setLocal] = useState<File>();
  const source = local ?? references[reference];
  const issues = project.space ? inspectLayout(project.space) : [];
  const current = images[active];
  const alerts = images.filter((i) => i.warning);
  useEffect(() => {
    if (waiting) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function run() {
      try {
        if (!scene.current) throw Error("No scene");
        const result = await scene.current.review(
          signal,
          (image: ReviewImage) => {
            if (!signal.aborted) setImages((old) => [...old, image]);
          },
        );
        if (!signal.aborted) {
          setMeshIssues(result);
          setState("done");
        }
      } catch {
        if (!signal.aborted) setState("failed");
      }
    }
    void run();
    return () => controller.abort();
  }, [scene, attempt, waiting]);
  const count = issues.length + meshIssues.length + alerts.length;
  return (
    <>
      <div role="status">
        <strong>
          {state === "running"
            ? "Checking views · " + images.length + " / " + reviewViews.length
            : state === "failed"
              ? "Visual review incomplete"
              : count
                ? count + " items to review"
                : "No conflicts detected"}
        </strong>
        <p>
          Checks cover modelled parts and preview exposure. Verify site
          measurements and fixings separately.
        </p>
      </div>
      {state === "failed" && (
        <p role="alert">
          Could not finish the previews. Wait for the scene to load and retry.
        </p>
      )}
      {issues.length > 0 && (
        <div className="grid gap-2">
          {issues.slice(0, 8).map((issue) => (
            <p key={issue}>{issue}</p>
          ))}
          {issues.length > 8 && (
            <p>
              And {issues.length - 8} more. Resolve these first, then check
              again.
            </p>
          )}
        </div>
      )}
      {meshIssues.map((issue) => (
        <p key={issue}>{issue}</p>
      ))}
      {project.space && (
        <Button variant="outline" onClick={edit}>
          Review measurements
        </Button>
      )}
      {current && (
        <>
          <div ref={preview} className={source ? styles.comparison : undefined}>
            {source && (
              <figure>
                <Reference file={source} />
                <figcaption>Reference</figcaption>
              </figure>
            )}
            <figure>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                className="aspect-video w-full rounded-control"
                src={current.src}
                alt={current.view + " preview"}
              />
              <figcaption>{current.view}</figcaption>
            </figure>
          </div>
          <div
            className="grid grid-cols-2 gap-2"
            role="group"
            aria-label="Review angles"
          >
            {images.map((image, i) => (
              <button
                key={image.view}
                aria-pressed={i === active}
                onClick={() => {setActive(i);showPreview()}}
                className={styles.reviewAngle}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  className="aspect-video w-full rounded-control"
                  src={image.src}
                  alt=""
                />
                {image.view}
                {image.warning ? " · Check" : ""}
              </button>
            ))}
          </div>
          {alerts.map((image) => (
            <p key={image.view}>
              {image.view} · {image.warning}
            </p>
          ))}
          <div className="grid gap-2">
            <p>
              Compare openings, proportions and finishes by eye. Reference
              images stay in this tab for review.
            </p>
            {references.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {references.map((_, i) => (
                  <Button
                    variant="outline"
                    size="compact"
                    key={i}
                    onClick={() => {
                      setLocal(undefined);
                      setReference(i);showPreview();
                    }}
                  >
                    Source {i + 1}
                  </Button>
                ))}
              </div>
            )}
            <label className="cursor-pointer underline vizora-touch focus-within:ring-2">
              {source ? "Choose another reference" : "Compare with a reference"}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {setLocal(file);showPreview();}
                  e.target.value = "";
                }}
              />
            </label>
          </div>
        </>
      )}
      <Button variant="outline" onClick={settings}>
        Camera &amp; lighting
      </Button>
      <Button
        disabled={state === "running"}
        onClick={() => {
          setState("running");
          setImages([]);
          setMeshIssues([]);
          setActive(0);
          setAttempt((n) => n + 1);
        }}
      >
        Run checks again
      </Button>
    </>
  );
}
