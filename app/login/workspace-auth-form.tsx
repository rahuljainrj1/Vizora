"use client";

import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import styles from "./login.module.css";

type PasswordStrength = {
  level: 0 | 1 | 2 | 3;
  label: string;
  meetsMinimum: boolean;
};
type FormErrors = {
  businessName?: string;
  email?: string;
  password?: string;
};

function getPasswordStrength(value: string): PasswordStrength {
  const meetsMinimum = value.length >= 8;
  const characterGroups = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((pattern) =>
    pattern.test(value),
  ).length;
  const level = !value
    ? 0
    : meetsMinimum && value.length >= 12 && characterGroups >= 3
      ? 3
      : meetsMinimum && characterGroups >= 2
        ? 2
        : 1;

  return {
    level,
    meetsMinimum,
    label: !value
      ? "Use 8 or more characters"
      : !meetsMinimum
        ? "Keep going"
        : level === 3
          ? "Strong password"
          : level === 2
            ? "Good password"
            : "Add numbers or symbols for strength",
  };
}

function validateBusinessName(value: string) {
  if (!value.trim()) return "Enter your showroom name.";
  if (value.trim().length > 120) return "Keep the showroom name under 120 characters.";
  return undefined;
}

function validateEmail(value: string) {
  const email = value.trim();
  if (!email) return "Enter your work email.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return "Enter a valid email address.";
  }
  if (email.length > 254) return "Keep the email address under 254 characters.";
  return undefined;
}

function validatePassword(value: string, signup: boolean) {
  if (!value) return signup ? "Create a password." : "Enter your password.";
  if (signup && value.length < 8) return "Use at least 8 characters.";
  if (value.length > 256) return "Keep the password under 256 characters.";
  return undefined;
}

export function WorkspaceAuthForm({
  signup,
  destination,
}: {
  signup: boolean;
  destination: string;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const [businessName, setBusinessName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);
  const businessNameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const passwordStrength = getPasswordStrength(password);
  const passwordDescription =
    [signup ? "workspace-password-strength" : null, errors.password ? "workspace-password-error" : null]
      .filter(Boolean)
      .join(" ") || undefined;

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
    event.preventDefault();
    if (submitting.current) return;

    const nextErrors: FormErrors = {
      businessName: signup ? validateBusinessName(businessName) : undefined,
      email: validateEmail(email),
      password: validatePassword(password, signup),
    };
    setErrors(nextErrors);

    const firstInvalid = nextErrors.businessName
      ? businessNameRef.current
      : nextErrors.email
        ? emailRef.current
        : nextErrors.password
          ? passwordRef.current
          : null;
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    submitting.current = true;
    setPending(true);
    setShowPassword(false);
    event.currentTarget.submit();
  }

  return (
    <form
      method="post"
      action="/auth/session"
      className={styles.form}
      onSubmit={submit}
      noValidate
      aria-busy={pending}
    >
      <input type="hidden" name="intent" value={signup ? "signup" : "login"} />
      <input type="hidden" name="next" value={destination} />

      {signup && (
        <div className={styles.field}>
          <label htmlFor="workspace-name" className={styles.label}>
            Showroom name
          </label>
          <div
            className={cn(
              styles.inputShell,
              errors.businessName && styles.inputShellInvalid,
            )}
          >
            <Building2 className={styles.inputIcon} size={17} aria-hidden="true" />
            <Input
              ref={businessNameRef}
              id="workspace-name"
              name="businessName"
              type="text"
              autoComplete="organization"
              placeholder="e.g. Oak & Stone Interiors"
              maxLength={120}
              required
              disabled={pending}
              value={businessName}
              onChange={(event) => {
                setBusinessName(event.target.value);
                setErrors((current) => ({ ...current, businessName: undefined }));
              }}
              onBlur={() =>
                setErrors((current) => ({
                  ...current,
                  businessName: validateBusinessName(businessName),
                }))
              }
              aria-invalid={errors.businessName ? true : undefined}
              aria-describedby={
                errors.businessName ? "workspace-name-error" : undefined
              }
              className={styles.input}
            />
          </div>
          {errors.businessName ? (
            <p id="workspace-name-error" role="alert" className={styles.fieldError}>
              {errors.businessName}
            </p>
          ) : null}
        </div>
      )}

      <div className={styles.field}>
        <label htmlFor="workspace-email" className={styles.label}>
          Work email
        </label>
        <div
          className={cn(styles.inputShell, errors.email && styles.inputShellInvalid)}
        >
          <Mail className={styles.inputIcon} size={17} aria-hidden="true" />
          <Input
            ref={emailRef}
            id="workspace-email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete={signup ? "email" : "username"}
            autoCapitalize="none"
            spellCheck={false}
            placeholder="you@yourshowroom.com"
            maxLength={254}
            required
            disabled={pending}
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setErrors((current) => ({ ...current, email: undefined }));
            }}
            onBlur={() =>
              setErrors((current) => ({
                ...current,
                email: validateEmail(email),
              }))
            }
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? "workspace-email-error" : undefined}
            className={styles.input}
          />
        </div>
        {errors.email ? (
          <p id="workspace-email-error" role="alert" className={styles.fieldError}>
            {errors.email}
          </p>
        ) : null}
      </div>

      <div className={styles.field}>
        <label htmlFor="workspace-password" className={styles.label}>
          Password
        </label>
        <div
          className={cn(
            styles.inputShell,
            errors.password && styles.inputShellInvalid,
          )}
        >
          <LockKeyhole className={styles.inputIcon} size={17} aria-hidden="true" />
          <Input
            ref={passwordRef}
            id="workspace-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete={signup ? "new-password" : "current-password"}
            autoCapitalize="none"
            spellCheck={false}
            placeholder={signup ? "Create a password" : "Enter your password"}
            minLength={signup ? 8 : undefined}
            maxLength={256}
            required
            disabled={pending}
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              setErrors((current) => ({ ...current, password: undefined }));
            }}
            onBlur={() =>
              setErrors((current) => ({
                ...current,
                password: validatePassword(password, signup),
              }))
            }
            aria-invalid={errors.password ? true : undefined}
            aria-describedby={passwordDescription}
            className={cn(styles.input, styles.inputTrailing)}
          />
          <button
            type="button"
            aria-controls="workspace-password"
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            disabled={pending}
            onClick={() => setShowPassword((visible) => !visible)}
            className={styles.passwordToggle}
          >
            {showPassword ? (
              <EyeOff size={18} aria-hidden="true" />
            ) : (
              <Eye size={18} aria-hidden="true" />
            )}
          </button>
        </div>
        {errors.password ? (
          <p id="workspace-password-error" role="alert" className={styles.fieldError}>
            {errors.password}
          </p>
        ) : null}
        {signup && (
          <div id="workspace-password-strength" className={styles.passwordHint}>
            <div className={styles.strengthRow}>
              <span className={styles.strengthLabel} aria-live="polite">
                {passwordStrength.label}
              </span>
              <div className={styles.strengthBars} aria-hidden="true">
                {[1, 2, 3].map((bar) => (
                  <span
                    key={bar}
                    className={cn(
                      styles.strengthBar,
                      bar <= passwordStrength.level && styles.strengthActive,
                      bar <= passwordStrength.level &&
                        passwordStrength.level === 2 &&
                        styles.strengthGood,
                      bar <= passwordStrength.level &&
                        passwordStrength.level === 3 &&
                        styles.strengthStrong,
                    )}
                  />
                ))}
              </div>
            </div>
            <p
              className={cn(
                styles.hint,
                passwordStrength.meetsMinimum && styles.hintValid,
              )}
            >
              {passwordStrength.meetsMinimum ? (
                <CheckCircle2 size={13} aria-hidden="true" />
              ) : (
                <LockKeyhole size={12} aria-hidden="true" />
              )}
              {passwordStrength.meetsMinimum
                ? "Minimum 8 characters met"
                : "Use at least 8 characters. A mix of characters adds strength."}
            </p>
          </div>
        )}
      </div>

      <Button
        type="submit"
        variant="default"
        loading={pending}
        disabled={pending}
        className={styles.submit}
      >
        {pending ? (signup ? "Creating account…" : "Signing in…") : signup ? "Create account" : "Sign in"}
        <ArrowRight className={styles.submitIcon} size={17} aria-hidden="true" />
      </Button>
      <span role="status" className="sr-only">
        {pending ? "Submitting your details" : ""}
      </span>
    </form>
  );
}
