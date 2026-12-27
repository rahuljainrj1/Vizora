"use client";
import { useState, useEffect } from "react";
import {
  catalogueOptions,
  loadCataloguePage,
  loadCatalogueOption,
} from "@/lib/product-assets/catalogue-materials";
import type { MaterialAsset, Surface } from "@/lib/product-assets/materials";
import { catalog, type Project, type Product, type Supplier } from "./catalog";
import styles from "./showroom.module.css";

export function surfaceFor(p: Product): Surface | undefined {
  if (p.id.startsWith("rail") || p.id === "sink" || p.id === "tap") return;
  const first = p.options[0];
  if (first.id === "plaster") return "wall";
  return first.surfaces[0];
}
type Maps = Record<string, MaterialAsset>;
export function useSupplierMaps(
  project: Project,
  guest: boolean,
  report: (s: string) => void,
) {
  const [state, setState] = useState<{
    refs: Project["supplier"];
    maps: Maps;
  }>();
  const refs = project.supplier,
    space = project.space;
  useEffect(() => {
    if (guest || !refs) return;
    const controller = new AbortController();
    const maps: Maps = {};
    const pending = new Map<string, ReturnType<typeof loadCatalogueOption>>();
    const tasks = catalog(space).filter((p) => refs[p.id] && surfaceFor(p));
    async function worker() {
      while (tasks.length && !controller.signal.aborted) {
        const p = tasks.pop()!;
        const surface = surfaceFor(p)!;
        const { reference } = refs![p.id];
        const key = surface + JSON.stringify(reference);
        if (!pending.has(key))
          pending.set(
            key,
            loadCatalogueOption(surface, reference, controller.signal),
          );
        const result = await pending.get(key)?.catch(() => null);
        if (result) maps[p.id] = result.material;
        else if (!controller.signal.aborted)
          report(
            "A supplier finish is unavailable. Showing its sample substitute.",
          );
      }
    }
    Promise.all([worker(), worker(), worker()]).then(() => {
      if (!controller.signal.aborted) setState({ refs, maps });
    });
    return () => controller.abort();
  }, [refs, space, guest, report]);
  return !guest && state?.refs === refs ? state?.maps : undefined;
}
type Result = { options: Supplier[]; count: number; failed?: boolean };
export function SupplierPicker({
  surface,
  choose,
}: {
  surface: Surface;
  choose: (value: Supplier) => void;
}) {
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<Result>();
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      loadCataloguePage(surface, offset, controller.signal, { search: query })
        .then((page) => {
          if (controller.signal.aborted) return;
          setData({
            count: page.products.length,
            options: page.products.flatMap((p) =>
              catalogueOptions(p, surface).map((o) => ({
                reference: o.reference,
                label: [o.material.label, p.brand, p.sku]
                  .filter(Boolean)
                  .join(" · ")
                  .slice(0, 260),
              })),
            ),
          });
        })
        .catch(() => {
          if (!controller.signal.aborted)
            setData({ failed: true, count: 0, options: [] });
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [surface, query, offset, open]);
  return (
    <div>
      <button
        className={styles.row}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        Supplier finishes {open ? "−" : "+"}
      </button>
      {open && (
        <div className="grid gap-2">
          <input
            className={styles.entry}
            aria-label="Search supplier catalogue"
            placeholder="Name or SKU"
            maxLength={120}
            value={query}
            onChange={(e) => {
              setData(undefined);
              setQuery(e.target.value);
              setOffset(0);
            }}
          />
          {!data ? (
            <p>Loading finishes…</p>
          ) : data.failed ? (
            <p>Catalogue unavailable.</p>
          ) : !data.options.length ? (
            <p>No prepared finishes on this page.</p>
          ) : (
            data.options.map((o) => (
              <button
                key={o.reference.materialId}
                className={styles.row}
                onClick={() => choose(o)}
              >
                {o.label}
              </button>
            ))
          )}
          <div className="flex justify-between">
            <button
              disabled={!offset}
              onClick={() => {
                setOffset(Math.max(0, offset - 12));
                setData(undefined);
              }}
            >
              Previous
            </button>
            <button
              disabled={!data?.count}
              onClick={() => {
                setOffset(offset + data!.count);
                setData(undefined);
              }}
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
