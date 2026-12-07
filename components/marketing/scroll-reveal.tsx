"use client";

import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";

type ScrollRevealProps = {
  className?: string;
  visibleClassName: string;
  children: ReactNode;
  threshold?: number;
  ariaLabel?: string;
};

export function ScrollReveal({ className, visibleClassName, children, threshold = 0.18, ariaLabel }: ScrollRevealProps) {
  const ref = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element || window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) {
      setVisible(true);
      setReady(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    }, { threshold });
    observer.observe(element);
    const frame = requestAnimationFrame(() => setReady(true));
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, [threshold]);

  return <div ref={ref as Ref<HTMLDivElement>} className={`${className ?? ""} ${ready ? "revealReady" : ""} ${visible ? visibleClassName : ""}`.trim()} aria-label={ariaLabel}>{children}</div>;
}
