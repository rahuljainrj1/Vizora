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

  useEffect(() => {
    const element = ref.current;
    if (!element || window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    }, { threshold });
    observer.observe(element);
    return () => observer.disconnect();
  }, [threshold]);

  return <div ref={ref as Ref<HTMLDivElement>} className={`${className ?? ""} ${visible ? visibleClassName : ""}`.trim()} aria-label={ariaLabel}>{children}</div>;
}
