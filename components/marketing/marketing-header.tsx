"use client";

import { preinit } from "react-dom";
import { Menu, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { marketingSans } from "@/app/marketing-font";
import styles from "@/app/marketing.module.css";
import type { getMarketingAction } from "@/lib/supabase/marketing";

const navLink = "inline-flex min-h-10 items-center px-2 text-sm font-normal text-body transition-colors hover:text-ink motion-reduce:transition-none";

const ctaLink =
  "inline-flex h-11 items-center whitespace-nowrap rounded-full bg-[#050505] px-5 " +
  "text-sm font-normal text-white transition-colors duration-150 " +
  "hover:bg-[#1d1d1a] active:scale-[0.98] " +
  "motion-reduce:transition-none desktop:min-h-10";

const sections = [
  { id: "showcase", label: "Platform" },
  { id: "showrooms", label: "Solutions" },
  { id: "pricing", label: "Pricing" },
];

export function MarketingHeader({
  action,
  home = false,
  overlay = false,
}: {
  action: Awaited<ReturnType<typeof getMarketingAction>>;
  home?: boolean;
  overlay?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const toggle = useRef<HTMLButtonElement>(null);

  // Keep the local fallback visible while the landing page's display fonts load.
  useEffect(() => {
    if (home) {
      preinit("https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400&family=Playfair+Display:wght@700&display=swap", { as: "style" });
    }
  }, [home]);

  useEffect(() => {
    const desktop = window.matchMedia("(width >= 1025px)");
    const onResize = () => {
      if (desktop.matches) setOpen(false);
    };
    desktop.addEventListener("change", onResize);
    return () => desktop.removeEventListener("change", onResize);
  }, []);

  useEffect(() => {
    // Restored documents can predate a sign-in or sign-out.
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  const close = () => setOpen(false);
  const dismiss = () => {
    close();
    toggle.current?.focus();
  };
  const links = sections.map(({ id, label }) => (
    <a key={id} className={navLink} href={`${home ? "" : "/"}#${id}`} onClick={close}>{label}</a>
  ));
  const signIn = !action.signedIn && <a href="/login" className={navLink} onClick={close}>Sign in</a>;

  return (
    <header
      id="top"
      className={`${styles.site} ${styles.masthead} ${overlay ? styles.overlayHeader : ""} ${marketingSans.variable}`}
      data-menu-open={open}
      onKeyDown={event => {
        if (open && event.key === "Escape") {
          event.preventDefault();
          dismiss();
        }
      }}
      onBlur={event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close();
      }}
    >
      <div className={`${styles.marketingNav} relative z-[1] mx-auto flex min-h-16 w-full max-w-[1280px] items-center justify-between gap-2 px-3 sm:min-h-[72px] sm:gap-3 sm:px-8 lg:px-12`}>
        <a href={home ? "#top" : "/"} aria-label="Vizora home" onClick={close}
          className={`${styles.wordmark} inline-flex min-h-11 shrink-0 items-center leading-none`}>
          Vizora
        </a>
        <nav aria-label="Main navigation" className="hidden items-center gap-2 desktop:flex">{links}</nav>
        <div className="flex items-center gap-1 sm:gap-2">
          <div className="hidden desktop:block">{signIn}</div>
          <a href={action.href} className={ctaLink} onClick={close}>{action.label}</a>
          <button ref={toggle} type="button" aria-expanded={open} aria-controls={menuId}
            aria-label={open ? "Close navigation" : "Open navigation"}
            className={`${styles.menuToggle} ${navLink} w-11 shrink-0 justify-center px-0 desktop:hidden`}
            onClick={() => setOpen(value => !value)}>
            {open ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
          </button>
        </div>
      </div>
      <div className={styles.menuBackdrop} aria-hidden="true" onClick={dismiss} />
      <nav id={menuId} aria-label="Main navigation" inert={!open} className={styles.mobileNav}>
        {links}
        {signIn}
      </nav>
    </header>
  );
}
