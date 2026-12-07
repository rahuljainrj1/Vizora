"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import styles from "./interface-preview.module.css";

const photo = (index: number) => `https://tryjuice.ai/api/photos/77a87707-b9ee-4df1-9ab0-e15f64696a7d/${index}.jpg`;

const products = [
  { name: "Natural Oak Shaker", sku: "CAB-101", category: "Cabinetry", status: "Saved", detail: "CAB-101 · White oak", material: "White oak", finish: "Natural matte" },
  { name: "Olive Shaker", sku: "CAB-102", category: "Cabinetry", status: "In review", detail: "CAB-102 · Painted MDF", material: "Painted MDF", finish: "Satin olive" },
  { name: "Veined Stone", sku: "TOP-014", category: "Surfaces", status: "Saved", detail: "TOP-014 · Natural stone", material: "Natural stone", finish: "Matte" },
  { name: "Light Oak Floor", sku: "FLR-021", category: "Floors", status: "In review", detail: "FLR-021 · Oak", material: "Oak", finish: "Natural" },
];

const swatches = [
  { name: "Granite Frost", paint: "linear-gradient(135deg,#e7e5df,#d5d2c8)", material: "Granite", finish: "Matte" },
  { name: "Granite Night", paint: "linear-gradient(135deg,#43433f,#2c2c29)", material: "Granite", finish: "Polished" },
  { name: "Marble Cloud", paint: "linear-gradient(135deg,#f2f1ed,#deddd6)", material: "Marble", finish: "Honed" },
  { name: "Marble Vein", paint: "linear-gradient(135deg,#d8d4cb,#b8b3a8)", material: "Marble", finish: "Matte" },
];

export function InterfacePreview() {
  const [selectedRow, setSelectedRow] = useState(1);
  const [selectedSwatch, setSelectedSwatch] = useState(0);
  const [saved, setSaved] = useState(false);
  const [visible, setVisible] = useState(false);
  const [armed, setArmed] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const selected = products[selectedRow];
  const swatch = swatches[selectedSwatch];

  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const element = frame.current;
    if (reducedMotion || !element || !("IntersectionObserver" in window)) {
      setVisible(true);
      setArmed(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    }, { threshold: 0.18 });
    observer.observe(element);
    const frameId = requestAnimationFrame(() => setArmed(true));
    return () => { observer.disconnect(); cancelAnimationFrame(frameId); };
  }, []);

  function selectRow(index: number) {
    setSelectedRow(index);
    setSelectedSwatch(0);
    setSaved(false);
  }

  return (
    <div className={`${styles.plinth} ${armed ? styles.armed : ""} ${visible ? styles.visible : ""}`} ref={frame}>
      <div className={styles.window} role="region" aria-label="Vizora application interface preview">
        <div className={styles.topbar}>
          <div className={styles.dots} aria-hidden="true"><i /><i /><i /></div>
          <span className={styles.url}>Sample interface · illustrative data</span>
          <div className={styles.topRight}><span className={styles.avatar}><Image src={photo(30)} alt="Sample team member" fill unoptimized sizes="18px" /></span><span className={styles.help} aria-label="Help">?</span></div>
        </div>
        <div className={styles.body}>
          <aside className={styles.rail} aria-label="Workspace sections">
            <div className={styles.railTop}><span className={styles.mark}>V</span><span className={`${styles.railIcon} ${styles.active}`}>▦</span><span className={styles.railIcon}>♧</span><span className={styles.railIcon}>▤</span><span className={styles.railIcon}>♙</span><span className={styles.railIcon}>⬡</span></div>
            <span className={styles.railHelp}>?</span>
          </aside>
          <div className={styles.mainPane}>
            <h3 className={styles.panelTitle}>Customer Shortlist</h3>
            <div className={styles.customerStrip}><div><small>Selection</small><strong>Sample customer shortlist</strong></div><div className={styles.total}><small>Products</small><strong>4</strong></div></div>
            <div className={styles.filters}><div className={styles.search}><span aria-hidden="true">⌕</span>Search products...</div><div className={styles.category}>Category <span aria-hidden="true">⌄</span></div></div>
            <table className={styles.table} aria-label="Sample saved products"><thead><tr><th>Product</th><th>SKU</th><th>Finish</th><th>Status</th></tr></thead><tbody>
              {products.map((product, index) => <tr key={product.name} className={selectedRow === index ? styles.selected : ""} aria-selected={selectedRow === index} tabIndex={0} onClick={() => selectRow(index)} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); selectRow(index); } }}><td>{product.name}</td><td>{product.sku}</td><td>{product.finish}</td><td><span className={styles.status}>{product.status}</span></td></tr>)}
            </tbody></table>
            <div className={styles.pointer} aria-hidden="true"><span>➤</span><b>Showroom</b></div>
          </div>
          <aside className={styles.details} aria-live="polite">
            <strong className={styles.detailTitle}>{selected.name}</strong><span className={styles.detailSub}>{selected.detail}</span>
            <div className={styles.swatchGrid}>{swatches.map((item, index) => <button type="button" key={item.name} className={`${styles.swatch} ${selectedSwatch === index ? styles.swatchActive : ""}`} aria-pressed={selectedSwatch === index} onClick={() => setSelectedSwatch(index)}><span style={{ background: item.paint }} /><small>{item.name}</small></button>)}</div>
            <h4 className={styles.label}>Description</h4><p className={styles.description}>A refined stone surface with natural veining, created for contemporary kitchens, bathrooms, and architectural interiors.</p>
            <h4 className={styles.label}>Attributes</h4><dl className={styles.attributes}><div><dt>Material</dt><dd>{swatch.material || selected.material}</dd></div><div><dt>Finish</dt><dd>{swatch.finish || selected.finish}</dd></div><div><dt>Availability</dt><dd>In stock</dd></div></dl>
            <button type="button" className={styles.save} onClick={() => { setSaved(value => !value); }}>{saved ? "Saved to shortlist" : "Save to shortlist"}</button>
          </aside>
        </div>
      </div>
    </div>
  );
}
