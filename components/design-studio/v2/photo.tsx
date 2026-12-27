"use client";

import { useEffect, useRef, useState } from "react";
import { Camera } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";

export function PhotoGenie({
  capture,
  name,
  disabled,
}: {
  capture: (
    signal: AbortSignal,
    progress?: (samples: number) => void,
  ) => Promise<Blob>;
  name: string;
  disabled: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [url, setUrl] = useState("");
  const [size, setSize] = useState("");
  const [error, setError] = useState(false);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  const request = useRef<AbortController | null>(null);
  const [samples, setSamples] = useState<number | null>(null);
  const [refined, setRefined] = useState(false);
  useEffect(() => () => request.current?.abort(), []);
  async function shoot(refine = false) {
    const element = dialog.current;
    if (!element) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setError(false);
    setSamples(refine ? 0 : null);
    if (!element.open) element.showModal();
    try {
      const blob = await capture(
        controller.signal,
        refine ? setSamples : undefined,
      );
      if (!controller.signal.aborted && element.open) {
        setSize("");
        setUrl(URL.createObjectURL(blob));
        setRefined(refine);
      }
    } catch {
      if (!controller.signal.aborted && element.open) setError(true);
    } finally {
      if (request.current === controller) setSamples(null);
    }
  }
  return (
    <>
      <Button
        title="PhotoGenie"
        aria-label="PhotoGenie"
        size="compact"
        disabled={disabled}
        onClick={() => shoot()}
      >
        <Camera />
        <span>PhotoGenie</span>
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby="photo-title"
        onClose={() => {
          request.current?.abort();
          setUrl("");
          setSamples(null);
          setRefined(false);
        }}
        className="m-auto w-[min(92vw,64rem)] rounded-panel bg-surface p-4 text-ink backdrop:bg-ink/60"
      >
        <h2 id="photo-title" className="text-h4 font-semibold">
          PhotoGenie · {refined ? "Finished render" : "Camera preview"}
        </h2>
        <p className="mb-3 text-caption">
          {name}
          {size && " · " + size}
        </p>
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element -- Local canvas export, no network image.
          <img
            src={url}
            onLoad={({ currentTarget: image }) =>
              setSize(image.naturalWidth + " × " + image.naturalHeight)
            }
            alt="Studio still of the configured space"
            className="mx-auto max-h-[64dvh] rounded-control object-contain"
          />
        ) : (
          <p role="status">
            {error
              ? "Couldn’t capture the room. Check that finishes have loaded and try again."
              : "Setting the lights…"}
          </p>
        )}
        {samples !== null && (
          <div className="mt-3 grid gap-1 text-caption" role="status">
            {samples === 0
              ? "Preparing the scene…"
              : `Tracing light · ${samples} of 64 passes`}
            <progress
              className="w-full accent-accent"
              value={samples}
              max={64}
            />
          </div>
        )}
        {error && url && (
          <p role="status" className="mt-3 text-caption">
            The detailed render couldn’t finish. Your quick preview is still
            available.
          </p>
        )}
        {url && !refined && samples === null && !error && (
          <p className="mt-3 text-caption">
            Render this view for sharing. PhotoGenie traces light through your
            room to refine shadows, reflections and finishes. This can take
            several minutes.
          </p>
        )}
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={() => dialog.current?.close()}>
            Back to studio
          </Button>
          {url && samples === null && (
            <a
              className={buttonVariants({
                variant: refined ? "default" : "outline",
              })}
              download={
                (name.trim() || "Vizora") +
                (refined ? " - PhotoGenie.png" : " - Preview.png")
              }
              href={url}
            >
              {refined ? "Download final PNG" : "Save preview"}
            </a>
          )}
          {url &&
            !refined &&
            (samples === null ? (
              <Button onClick={() => shoot(true)}>
                {error ? "Retry render" : "Render final image"}
              </Button>
            ) : (
              <Button
                variant="outline"
                onClick={() => {
                  request.current?.abort();
                  setSamples(null);
                }}
              >
                Cancel render
              </Button>
            ))}
        </div>
      </dialog>
    </>
  );
}
