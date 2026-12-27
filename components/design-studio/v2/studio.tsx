"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createStore, useStore } from "zustand";
import { Maximize, RotateCcw, Share2, ArrowLeft } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  products,
  decode,
  dimensions,
  finishes,
  handles,
  initial,
  money,
  price,
  type Choice,
} from "./catalog";
import type { mount } from "./scene";

const views = ["Overview", "Focus", "Eye level", "Plan"];
const field =
  "vizora-control w-full min-w-0 rounded-control border border-hairline bg-surface px-2 py-2 text-detail";
export function Studio({ workspace = "guest" }: { workspace?: string }) {
  const [store] = useState(() =>
    createStore(() => ({
      project: initial(),
      index: 2,
      light: 0,
      mode: "Overview",
      parallel: false,
    })),
  );
  const { project, index, light, mode, parallel } = useStore(store);
  const host = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const scene = useRef<ReturnType<typeof mount> | null>(null);
  const [notice, message] = useState("");
  const [fallback, setFallback] = useState("");
  const [loading, setLoading] = useState(true);
  const key = "vizora:studio:2:" + workspace;
  useEffect(() => {
    let ended = false;
    try {
      const raw = location.hash
        ? decodeURIComponent(location.hash.slice(1))
        : localStorage.getItem(key);
      if (raw) store.setState({ project: decode(raw) });
    } catch {
      queueMicrotask(() =>
        message("Could not open this design. Showing the sample kitchen."),
      );
    }
    import("./scene")
      .then(({ mount }) => {
        if (ended || !host.current) return;
        scene.current = mount(
          host.current,
          (index: number) => store.setState({ index, mode: "Focus" }),
          message,
        );
        const sync = () => {
          const s = store.getState();
          scene.current?.update(s.project.items, s.index, s.light);
          scene.current?.view(s.mode, s.parallel, true);
        };
        sync();
        setLoading(false);
      })
      .catch((error) => {
        if (!ended) {
          console.error(error);
          message("3D unavailable. Check WebGL and reload.");
          setLoading(false);
        }
      });
    return () => {
      ended = true;
      scene.current?.dispose();
      scene.current = null;
    };
  }, [key, store]);
  useEffect(
    () => scene.current?.update(project.items, index, light),
    [project.items, index, light],
  );
  useEffect(() => scene.current?.view(mode, parallel), [mode, parallel, index]);
  const p = products[index],
    c = project.items[index],
    asset = p.options[c[0]];
  const size = dimensions(p, c);
  const total = products.reduce(
    (sum, item, i) => sum + price(item, project.items[i]),
    0,
  );
  function edit(next: Choice) {
    const items = project.items.slice();
    items[index] = next;
    store.setState({ project: { ...project, items } });
    message("");
    setFallback("");
  }
  function select(index: number) {
    store.setState({ index, mode: "Focus" });
  }
  function save() {
    try {
      localStorage.setItem(key, JSON.stringify(project));
      if (location.hash) history.replaceState(null, "", location.pathname);
      message("Saved in this browser. Reopening 2.0 restores this design.");
    } catch {
      message("Browser storage unavailable. Share a link to keep this design.");
    }
  }
  async function share() {
    const url =
      location.origin +
      "/showroom/v2#" +
      encodeURIComponent(JSON.stringify(project));
    try {
      await navigator.clipboard.writeText(url);
      message("Link copied. Anyone with it can open this snapshot.");
    } catch {
      setFallback(url);
      message("Copy this link to share the design.");
    }
  }
  return (
    <div
      ref={root}
      className={`flex min-w-0 flex-col overflow-y-auto bg-surface-soft text-detail text-ink fullscreen:h-dvh ${workspace === "guest" ? "h-dvh" : "h-[calc(100dvh-var(--vizora-header-inset))]"}`}
    >
      <header className="flex flex-wrap items-center gap-2 border-b border-hairline bg-surface px-4 py-2">
        <Link
          className={buttonVariants({ variant: "ghost", size: "compact" })}
          href={workspace === "guest" ? "/" : "/design-studio"}
        >
          <ArrowLeft size={16} />
          Studio 2.0
        </Link>
        <input
          aria-label="Project name"
          maxLength={60}
          className="min-w-32 flex-1 text-label font-semibold"
          value={project.name}
          onChange={(e) => {
            store.setState({ project: { ...project, name: e.target.value } });
            message("");
            setFallback("");
          }}
        />
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="compact"
            onClick={() => {
              if (
                confirm(
                  "Reset all edits to the sample kitchen? Your saved copy stays until you save again.",
                )
              ) {
                store.setState({
                  project: initial(),
                  index: 2,
                  light: 0,
                  parallel: false,
                  mode: "Overview",
                });
                scene.current?.view("Overview", false);
                message("");
                setFallback("");
              }
            }}
          >
            Reset
          </Button>
          <Button variant="outline" size="compact" onClick={share}>
            <Share2 />
            Share
          </Button>
          <Button size="compact" onClick={save}>
            Save
          </Button>
        </div>
      </header>
      {notice && (
        <div role="status" className="bg-surface px-4 py-2 text-caption">
          {notice}
          {fallback && (
            <input
              className={field}
              aria-label="Share link"
              readOnly
              onFocus={(e) => e.target.select()}
              value={fallback}
            />
          )}
        </div>
      )}
      <div className="grid flex-1 grid-cols-1 min-[481px]:grid-cols-2 desktop:min-h-0 desktop:grid-cols-[15rem_minmax(0,1fr)_14rem]">
        <section className="order-first col-span-full flex min-w-0 flex-col bg-surface-soft touch-layout:[@media(min-height:600px)]:sticky touch-layout:top-0 touch-layout:z-10 desktop:order-none desktop:col-span-1 desktop:col-start-2 desktop:row-start-1 desktop:min-h-0">
          <div className="flex items-center gap-1 overflow-x-auto p-2 desktop:flex-wrap desktop:justify-center">
            <select
              aria-label="Camera"
              className="vizora-touch text-label"
              value={mode}
              onChange={(e) => store.setState({ mode: e.target.value })}
            >
              {views.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <select
              aria-label="Light"
              className="vizora-touch text-label"
              value={light}
              onChange={(e) => store.setState({ light: +e.target.value })}
            >
              {["Daylight", "Studio", "Evening"].map((x, i) => (
                <option key={x} value={i}>
                  {x}
                </option>
              ))}
            </select>
            <Button
              variant="ghost"
              size="compact"
              disabled={mode === "Plan"}
              aria-pressed={parallel || mode === "Plan"}
              onClick={() => store.setState({ parallel: !parallel })}
            >
              {parallel || mode === "Plan" ? "Ortho" : "Perspective"}
            </Button>
            <Button
              variant="ghost"
              size="compact"
              aria-label="Reset camera"
              onClick={() => {
                store.setState({ mode: "Overview", parallel: false });
                scene.current?.view("Overview", false);
              }}
            >
              <RotateCcw />
            </Button>
            <Button
              variant="ghost"
              size="compact"
              aria-label="Fullscreen"
              onClick={() => {
                if (document.fullscreenElement) void document.exitFullscreen();
                else if (root.current?.requestFullscreen)
                  void root.current
                    .requestFullscreen()
                    .catch(() => message("Fullscreen unavailable"));
                else message("Fullscreen unavailable");
              }}
            >
              <Maximize />
            </Button>
          </div>
          <div className="relative h-[36dvh] min-h-36 desktop:h-auto desktop:min-h-0 desktop:flex-1">
            <div
              ref={host}
              className="absolute inset-0 overflow-hidden"
              aria-label="3D kitchen"
            />
            {loading && (
              <span className="absolute inset-0 grid place-items-center">
                Preparing kitchen…
              </span>
            )}
          </div>
          <div className="flex flex-wrap justify-between gap-1 px-3 py-2 text-caption">
            <strong>{p.name}</strong>
            <span>
              Drag to orbit · Pinch or scroll to zoom · Two fingers to pan
            </span>
          </div>
        </section>
        <aside className="flex min-w-0 flex-col gap-4 bg-surface p-4 desktop:col-start-1 desktop:row-start-1 desktop:overflow-auto">
          <label className="grid gap-1 text-label">
            Product
            <select
              className={field}
              value={index}
              onChange={(e) => select(+e.target.value)}
            >
              {products.map((x, i) => (
                <option key={x.id} value={i}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
          <fieldset>
            <legend className="mb-2 text-label">Material</legend>
            <div className="grid grid-cols-2 gap-2">
              {p.options.map((a, i) => {
                const delta =
                  price(p, [i, c[1], c[2], c[3], c[4], c[5], c[6]]) -
                  price(p, c);
                return (
                  <button
                    key={a.id}
                    aria-pressed={i === c[0]}
                    className="overflow-hidden rounded-control border border-hairline pb-1 text-left text-caption aria-pressed:border-current aria-pressed:ring-1"
                    onClick={() =>
                      edit([i, c[1], c[2], c[3], c[4], c[5], c[6]])
                    }
                  >
                    <span
                      className="block h-14 bg-cover bg-center bg-blend-multiply"
                      style={{
                        backgroundImage: "url(" + a.maps.albedo + ")",
                        backgroundColor: a.tint ?? "#fff",
                      }}
                    />
                    <span className="block px-1 pt-1">{a.label}</span>
                    <span className="block px-1 text-micro">
                      {i === c[0]
                        ? "✓ Selected"
                        : (delta > 0 ? "+" : "") + money(delta)}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>
          <label className="grid gap-1">
            Finish
            <select
              className={field}
              value={c[1]}
              onChange={(e) =>
                edit([c[0], +e.target.value, c[2], c[3], c[4], c[5], c[6]])
              }
            >
              {finishes.map((x, i) => (
                <option key={x} value={i}>
                  {x}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center justify-between">
            Colour tint
            <input
              type="color"
              value={c[2]}
              onChange={(e) =>
                edit([c[0], c[1], e.target.value, c[3], c[4], c[5], c[6]])
              }
            />
          </label>
          {p.handles && (
            <label className="grid gap-1">
              Handle
              <select
                className={field}
                value={c[3]}
                onChange={(e) =>
                  edit([c[0], c[1], c[2], +e.target.value, c[4], c[5], c[6]])
                }
              >
                {handles.map((x, i) => (
                  <option key={x} value={i}>
                    {x}
                  </option>
                ))}
              </select>
            </label>
          )}
        </aside>
        <aside className="min-w-0 space-y-4 border-l border-hairline bg-surface p-4 desktop:overflow-auto">
          <div>
            <p className="text-caption">Specifications</p>
            <h2 className="text-h4 font-semibold">{p.name}</h2>
          </div>
          <p>
            {asset.label} · {finishes[c[1]]}
            <br />
            {c[2]}
            {p.handles && " · " + handles[c[3]]}
          </p>
          {p.id.startsWith("upper")
            ? ["Width", "Height", "Depth"].map((x, i) => (
                <label key={x} className="grid gap-1">
                  {x} · {size[i]} mm
                  <input
                    type="range"
                    min={p.size[i] - [350, 350, 120][i]}
                    max={p.size[i]}
                    step={10}
                    value={size[i]}
                    onChange={(e) => {
                      const next: Choice = [...c];
                      next[4 + i] = p.size[i] - Number(e.target.value);
                      edit(next);
                    }}
                  />
                </label>
              ))
            : size.length > 0 && (
                <p>
                  {size.join(" × ")} mm
                  <br />
                  Width × height × depth
                </p>
              )}
          <div className="border-t border-hairline pt-3">
            <span className="text-caption">Item estimate</span>
            <p className="text-h3 font-semibold">{money(price(p, c))}</p>
          </div>
          <p className="text-caption">
            Demo rates for configured items. Excludes appliances, installation
            and taxes.
          </p>
        </aside>
      </div>
      <footer className="flex shrink-0 flex-wrap items-center gap-3 border-t border-hairline bg-surface p-3">
        <div>
          <p className="text-caption">
            Kitchen estimate · {products.length} items
          </p>
          <strong className="text-h4">{money(total)}</strong>
        </div>
        <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto p-1 touch-layout:basis-full">
          {products.map((x, i) => (
            <button
              className="shrink-0 rounded-control border border-hairline px-3 py-2 text-left text-caption aria-pressed:border-current"
              key={x.id}
              aria-pressed={index === i}
              onClick={() => select(i)}
            >
              {x.name}
              <br />
              {x.options[project.items[i][0]].label} ·{" "}
              {money(price(x, project.items[i]))}
            </button>
          ))}
        </div>
      </footer>
    </div>
  );
}
