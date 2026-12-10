"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import styles from "./showroom-rail.module.css";

const photos = [
  [12, "Consultant and client looking at floor samples on warm wooden flooring"],
  [13, "Man in brown jacket and woman in cream beside tall slate window frames"],
  [14, "Woman in beige coat holding a tablet in a bright display space"],
  [15, "Close-up of fanned wood-grain sample boards"],
  [16, "Woman in white blazer holding an open material sample book"],
  [17, "Close-up of dark ribbed architectural material samples"],
  [18, "Display of vertically hanging wood and material samples"],
] as const;
const photoUrl = (index: number) => `https://tryjuice.ai/api/photos/77a87707-b9ee-4df1-9ab0-e15f64696a7d/${index}.jpg`;

export function ShowroomRail() {
  const track = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [armed, setArmed] = useState(false);
  const paused = useRef(false);

  useEffect(() => {
    const element = track.current;
    if (!element) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) {
      const frame = requestAnimationFrame(() => { setVisible(true); setArmed(true); });
      return () => cancelAnimationFrame(frame);
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    }, { threshold: 0.18 });
    observer.observe(element);
    const frame = requestAnimationFrame(() => setArmed(true));
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, []);

  useEffect(() => {
    const element = track.current;
    if (!element || !visible || window.matchMedia("(prefers-reduced-motion: reduce)").matches || window.innerWidth <= 800) return;
    let offset = 0;
    let last = performance.now();
    let frame = 0;
    let step = 0;
    const measure = () => {
      const card = element.querySelector<HTMLElement>("[data-rail-card]");
      if (card) step = card.getBoundingClientRect().width + 15;
    };
    measure();
    const animate = (now: number) => {
      const delta = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (!paused.current && step) {
        offset -= 25 * delta;
        if (offset <= -step * photos.length) offset += step * photos.length;
        element.style.transform = `translate3d(${offset}px,0,0)`;
      }
      frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    const resize = () => { measure(); };
    window.addEventListener("resize", resize);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("resize", resize); };
  }, [visible]);

  return (
    <div className={styles.viewport} onMouseEnter={() => { paused.current = true; }} onMouseLeave={() => { paused.current = false; }} onFocusCapture={() => { paused.current = true; }} onBlurCapture={() => { paused.current = false; }}>
      <div ref={track} className={`${styles.track} ${armed ? styles.armed : ""} ${visible ? styles.visible : ""}`}>
        {[...photos, ...photos].map(([index, alt], i) => <div data-rail-card={i === 0 || undefined} key={`${index}-${i}`} className={styles.card}><Image src={photoUrl(index)} alt={i < photos.length ? alt : ""} fill unoptimized sizes="(max-width: 800px) 230px, 332px" /></div>)}
      </div>
    </div>
  );
}
