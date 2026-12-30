import { useEffect, useRef, useState, type RefObject } from "react";
import type { mount } from "./scene";
import styles from "./showroom.module.css";

export function RevealControls({
  scene,
  tour,
  source,
  onDone,
}: {
  scene: RefObject<ReturnType<typeof mount> | null>;
  source?: File;
  tour: string;
  onDone: () => void;
}) {
  const [label, setLabel] = useState("Layout");
  const [reduced] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const bar = useRef<HTMLDivElement>(null);
  const reference = useRef<HTMLImageElement>(null);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  }, [onDone]);
  useEffect(() => {
    const player = scene.current;
    const image = reference.current;
    const url = source && image ? URL.createObjectURL(source) : null;
    if (image && url) image.src = url;
    let active = true;
    const finish = () => {
      if (active) {
        active = false;
        done.current();
      }
    };
    function skip() {
      player?.skipReveal();
      finish();
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") skip();
    }
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    media.addEventListener("change", skip);
    window.addEventListener("keydown", escape);
    const start = requestAnimationFrame(() => {
      try {
        if (
          !player?.playReveal(
            (value: number, phase: string) => {
              if (!active) return;
              setLabel(phase);
              if (bar.current)
                bar.current.style.transform = "scaleX(" + value + ")";
              if (image)
                image.style.opacity = String(
                  Math.max(0, Math.min(1, (0.138 - value) * 16)),
                );
            },
            finish,
            reduced,
            tour,
          )
        )
          queueMicrotask(finish);
      } catch {
        queueMicrotask(finish);
      }
    });
    return () => {
      cancelAnimationFrame(start);
      active = false;
      media.removeEventListener("change", skip);
      window.removeEventListener("keydown", escape);
      player?.skipReveal();
      if (url) URL.revokeObjectURL(url);
    };
  }, [scene, source, reduced, tour]);
  return (
    <div
      className={styles.reveal}
      aria-label={tour ? "Walkthrough" : "Design reveal"}
      role="region"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {source && <img ref={reference} alt="Original space reference" />}
      <div className={styles.revealBar}>
        <span aria-live="polite">{label}</span>
        {reduced && (
          <button autoFocus onClick={() => scene.current?.advanceReveal()}>
            Next
          </button>
        )}
        <button
          autoFocus={!reduced}
          aria-label={tour ? "Skip walkthrough" : "Skip reveal"}
          onClick={() => {
            scene.current?.skipReveal();
            onDone();
          }}
        >
          Skip
        </button>
        <div aria-hidden="true" ref={bar} />
      </div>
    </div>
  );
}
