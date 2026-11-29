"use client";

import { ArrowRight, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import marketingStyles from "../marketing.module.css";

const fieldClass = "h-12 rounded-lg border-[color-mix(in_srgb,var(--body)_65%,var(--surface-soft))] bg-surface-soft px-3.5 text-base focus:border-[var(--accent-hover)] focus-visible:ring-2 focus-visible:ring-[var(--accent-hover)] focus-visible:ring-offset-2";
const labelClass = "text-sm font-semibold text-ink";

export function WorkspaceAuthForm({ signup, destination }: { signup: boolean; destination: string }) {
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);

  useEffect(() => {
    // A browser can restore the submitted form when the user navigates back.
    function resetSubmission(event: PageTransitionEvent) {
      if (event.persisted) {
        submitting.current = false;
        setPending(false);
      }
    }

    window.addEventListener("pageshow", resetSubmission);
    return () => window.removeEventListener("pageshow", resetSubmission);
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    if (submitting.current) {
      event.preventDefault();
      return;
    }

    submitting.current = true;
    setPending(true);
    setShowPassword(false);
  }

  return (
    <form method="post" action="/auth/session" className="mt-6 grid gap-4 sm:mt-7" onSubmit={submit}>
      <input type="hidden" name="intent" value={signup ? "signup" : "login"} />
      <input type="hidden" name="next" value={destination} />

      {signup && (
        <div className="grid gap-1.5">
          <label htmlFor="workspace-name" className={labelClass}>Showroom name</label>
          <Input id="workspace-name" name="businessName" autoComplete="organization" maxLength={120} required className={fieldClass} />
        </div>
      )}

      <div className="grid gap-1.5">
        <label htmlFor="workspace-email" className={labelClass}>Email address</label>
        <Input
          id="workspace-email"
          name="email"
          type="email"
          autoComplete={signup ? "email" : "username"}
          autoCapitalize="none"
          spellCheck={false}
          maxLength={254}
          required
          className={fieldClass}
        />
      </div>

      <div className="grid gap-1.5">
        <label htmlFor="workspace-password" className={labelClass}>Password</label>
        <div className="relative">
          <Input
            id="workspace-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete={signup ? "new-password" : "current-password"}
            autoCapitalize="none"
            spellCheck={false}
            minLength={signup ? 8 : undefined}
            maxLength={256}
            required
            aria-describedby={signup ? "workspace-password-hint" : undefined}
            className={cn(fieldClass, "pr-14")}
          />
          <button
            type="button"
            aria-controls="workspace-password"
            aria-label={showPassword ? "Hide password" : "Show password"}
            onClick={() => setShowPassword((visible) => !visible)}
            className="absolute inset-y-0 right-0.5 my-auto grid size-11 place-items-center rounded-md text-body hover:bg-surface-card hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent-hover)]"
          >
            {showPassword ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
          </button>
        </div>
        {signup && <p id="workspace-password-hint" className="text-sm text-body">Use at least 8 characters.</p>}
      </div>

      <Button
        type="submit"
        variant="ink"
        aria-disabled={pending || undefined}
        className={cn(marketingStyles.primary, "mt-1 h-12 w-full rounded-lg text-sm! font-semibold! focus-visible:ring-[var(--accent-hover)] focus-visible:ring-offset-2 aria-disabled:cursor-wait")}
      >
        {pending ? (signup ? "Creating account…" : "Signing in…") : (signup ? "Create account" : "Sign in")}
        {pending
          ? <LoaderCircle size={17} className="motion-safe:animate-spin" aria-hidden="true" />
          : <ArrowRight size={17} aria-hidden="true" />}
      </Button>
      <span role="status" className="sr-only">{pending ? "Submitting your details" : ""}</span>
    </form>
  );
}
