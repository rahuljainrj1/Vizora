"use client";

import Image from "next/image";
import { Menu, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { marketingSans } from "@/app/marketing-font";
import styles from "@/app/marketing.module.css";
import type { getMarketingAction } from "@/lib/supabase/marketing";

const navLink =
  "inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-body " +
  "transition-colors hover:bg-black/5 hover:text-ink motion-reduce:transition-none sm:min-h-10";

const ctaLink =
  "inline-flex min-h-11 items-center whitespace-nowrap rounded-lg bg-[var(--accent)] px-3 sm:px-4 " +
  "text-sm font-semibold text-white shadow-sm transition-[background-color,box-shadow,transform] duration-150 " +
  "hover:bg-[var(--accent-hover)] hover:shadow-md active:scale-[0.98] " +
  "motion-reduce:transition-none sm:min-h-10";

const sections = [
  { id: "how-it-works", label: "How it works" },
  { id: "demo", label: "Demo" },
  { id: "pricing", label: "Pricing" },
];

export function MarketingHeader({
  action,
  home = false,
}: {
  action: Awaited<ReturnType<typeof getMarketingAction>>;
  home?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 40rem)");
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
      className={`${styles.site} ${styles.masthead} ${marketingSans.variable}`}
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
      <div className="relative z-[1] mx-auto flex min-h-16 w-full max-w-[1280px] items-center justify-between gap-2 bg-surface-soft px-3 sm:min-h-[72px] sm:gap-3 sm:px-8 lg:px-12">
        <a href={home ? "#top" : "/"} aria-label="Vizora home" onClick={close}
          className={`${styles.wordmark} inline-flex min-h-11 shrink-0 items-center gap-1.5 leading-none text-current sm:gap-2`}>
          <Image src="/brand/vizora-mark.svg" alt="" width={28} height={28} className="size-7" />
          Vizora
        </a>
        <nav aria-label="Main navigation" className="hidden items-center gap-2 sm:flex">{links}</nav>
        <div className="flex items-center gap-1 sm:gap-2">
          <div className="hidden sm:block">{signIn}</div>
          <a href={action.href} className={ctaLink} onClick={close}>{action.label}</a>
          <button ref={toggle} type="button" aria-expanded={open} aria-controls={menuId}
            aria-label={open ? "Close navigation" : "Open navigation"}
            className={`${styles.menuToggle} ${navLink} w-11 shrink-0 justify-center px-0 sm:hidden`}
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
