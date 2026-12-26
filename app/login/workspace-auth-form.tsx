"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import styles from "./login.module.css";

type FieldName = "businessName" | "email" | "password";
type FormErrors = Partial<Record<FieldName, string>>;

function validateBusinessName(value: string) {
  if (!value.trim()) return "Enter your showroom name.";
  if (value.trim().length > 120) return "Keep the showroom name under 120 characters.";
  return undefined;
}

function validateEmail(value: string) {
  const email = value.trim();
  if (!email) return "Enter your work email.";
  if (email.length > 254) return "Keep the email address under 254 characters.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Enter a valid email address.";
  return undefined;
}

function validatePassword(value: string, signup: boolean) {
  if (!value) return signup ? "Create a password." : "Enter your password.";
  if (signup && value.length < 8) return "Use at least 8 characters.";
  if (value.length > 256) return "Keep the password under 256 characters.";
  return undefined;
}

function Field({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className={styles.fieldError}>
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className={styles.hint}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function WorkspaceAuthForm({ signup, destination }: { signup: boolean; destination: string }) {
  const [showPassword, setShowPassword] = useState(false);
  const [businessName, setBusinessName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [attempted, setAttempted] = useState(false);
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);
  const businessNameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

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

  function setError(field: FieldName, message: string | undefined) {
    setErrors((current) => ({ ...current, [field]: message }));
  }

  // Before the first submit, only flag fields the person actually typed in.
  // Tabbing through an empty field should not produce an error.
  function onBlurValidate(field: FieldName, value: string, message: string | undefined) {
    if (attempted || value) setError(field, message);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;

    const nextErrors: FormErrors = {
      businessName: signup ? validateBusinessName(businessName) : undefined,
      email: validateEmail(email),
      password: validatePassword(password, signup),
    };
    setAttempted(true);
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

  const describedBy = (id: string, error?: string, hint?: string) =>
    error ? `${id}-error` : hint ? `${id}-hint` : undefined;

  const passwordHint = signup ? "At least 8 characters." : undefined;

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
        <Field id="workspace-name" label="Showroom name" error={errors.businessName}>
          <input
            ref={businessNameRef}
            id="workspace-name"
            name="businessName"
            type="text"
            autoComplete="organization"
            placeholder="Oak & Stone Interiors"
            maxLength={120}
            required
            readOnly={pending}
            value={businessName}
            onChange={(event) => {
              setBusinessName(event.target.value);
              if (errors.businessName) setError("businessName", undefined);
            }}
            onBlur={() => onBlurValidate("businessName", businessName, validateBusinessName(businessName))}
            aria-invalid={errors.businessName ? true : undefined}
            aria-describedby={describedBy("workspace-name", errors.businessName)}
            className={styles.input}
          />
        </Field>
      )}

      <Field id="workspace-email" label="Work email" error={errors.email}>
        <input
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
          readOnly={pending}
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            if (errors.email) setError("email", undefined);
          }}
          onBlur={() => onBlurValidate("email", email, validateEmail(email))}
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={describedBy("workspace-email", errors.email)}
          className={styles.input}
        />
      </Field>

      <Field id="workspace-password" label="Password" error={errors.password} hint={passwordHint}>
        <div className={styles.passwordWrap}>
          <input
            ref={passwordRef}
            id="workspace-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete={signup ? "new-password" : "current-password"}
            autoCapitalize="none"
            spellCheck={false}
            minLength={signup ? 8 : undefined}
            maxLength={256}
            required
            readOnly={pending}
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              if (errors.password) setError("password", undefined);
            }}
            onBlur={() => onBlurValidate("password", password, validatePassword(password, signup))}
            aria-invalid={errors.password ? true : undefined}
            aria-describedby={describedBy("workspace-password", errors.password, passwordHint)}
            className={`${styles.input} ${styles.inputTrailing}`}
          />
          <button
            type="button"
            aria-controls="workspace-password"
            disabled={pending}
            onClick={() => setShowPassword((visible) => !visible)}
            className={styles.passwordToggle}
          >
            {showPassword ? "Hide" : "Show"}
          </button>
        </div>
      </Field>

      <button type="submit" disabled={pending} className={styles.submit}>
        {pending && <span className={styles.spinner} aria-hidden="true" />}
        {pending ? (signup ? "Creating account…" : "Signing in…") : signup ? "Create account" : "Sign in"}
      </button>
      <span role="status" className={pending && signup ? styles.subtitle : styles.srOnly}>
        {pending ? (signup ? "Setting up your workspace. Next, review your showroom profile." : "Submitting your details") : ""}
      </span>
    </form>
  );
}