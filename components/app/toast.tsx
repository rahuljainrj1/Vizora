"use client";

import {
  CheckCircle2,
  CircleAlert,
  Info,
  X,
} from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

type ToastTone = "success" | "error" | "info";

type ToastInput = {
  title: string;
  description?: string;
  tone?: ToastTone;
  duration?: number | null;
  progress?: number;
  action?: { href: string; label: string };
};

type ToastItemData = ToastInput & {
  id: string;
  tone: ToastTone;
};

type ToastContextValue = {
  pushToast: (toast: ToastInput) => string;
  dismissToast: (id: string) => void;
  updateToast: (id: string, input: ToastInput) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItemData[]>([]);
  const sequence = useRef(0);

  const dismissToast = useCallback((id: string) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const pushToast = useCallback((input: ToastInput) => {
    sequence.current += 1;
    const id = `toast-${Date.now()}-${sequence.current}`;
    setToasts((current) => [
      ...current.slice(-3),
      { ...input, id, tone: input.tone ?? "info" },
    ]);
    return id;
  }, []);

  const updateToast = useCallback((id: string, input: ToastInput) => {
    setToasts(current => current.map(toast => toast.id === id ? { ...input, id, tone: input.tone ?? "info" } : toast));
  }, []);
  const value = useMemo(() => ({ pushToast, dismissToast, updateToast }), [dismissToast, pushToast, updateToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-relevant="additions"
        className="pointer-events-none fixed inset-x-4 bottom-4 z-(--vizora-layer-toast) flex flex-col items-end gap-2 pb-(--vizora-safe-bottom) sm:left-auto sm:right-5 sm:bottom-5 sm:w-[min(380px,calc(100vw-2.5rem))]"
      >
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onDismiss={dismissToast} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastItem({
  toast,
  onDismiss,
}: {
  toast: ToastItemData;
  onDismiss: (id: string) => void;
}) {
  useEffect(() => {
    if (toast.duration === null) return;
    const timeout = window.setTimeout(
      () => onDismiss(toast.id),
      toast.duration ?? (toast.tone === "error" ? 7000 : 4000),
    );
    return () => window.clearTimeout(timeout);
  }, [onDismiss, toast.duration, toast.id, toast.tone]);

  const Icon = {
    success: CheckCircle2,
    error: CircleAlert,
    info: Info,
  }[toast.tone];

  return (
    <div
      role={toast.tone === "error" ? "alert" : "status"}
      className={cn(
        "pointer-events-auto flex w-full items-start gap-3 rounded-panel border bg-surface-soft p-4 text-ink shadow-overlay animate-[ui-toast-in_180ms_ease-out]",
        toast.tone === "success" && "border-success/25",
        toast.tone === "error" && "border-danger/30",
        toast.tone === "info" && "border-hairline",
      )}
    >
      <Icon
        aria-hidden="true"
        className={cn(
          "mt-0.5 size-5 shrink-0",
          toast.tone === "success" && "text-success",
          toast.tone === "error" && "text-danger",
          toast.tone === "info" && "text-accent",
        )}
      />
      <div className="min-w-0 flex-1">
        <p className="text-detail font-semibold leading-5">{toast.title}</p>
        {toast.description ? (
          <p className="mt-1 text-detail leading-5 text-muted">{toast.description}</p>
        ) : null}
        {toast.progress !== undefined && <div className="mt-2 flex items-center gap-2">
          <progress className="h-1.5 min-w-0 flex-1 accent-accent" aria-label={`${toast.title} progress`} max={100} value={toast.progress} />
          <span className="text-caption tabular-nums text-muted">{toast.progress}%</span>
        </div>}
        {toast.action && <Link href={toast.action.href} onClick={() => onDismiss(toast.id)}
          className="mt-2 inline-flex rounded-sm text-detail font-semibold text-accent underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-focus-ring">
          {toast.action.label}
        </Link>}
      </div>
      <button
        type="button"
        aria-label="Dismiss notification"
        onClick={() => onDismiss(toast.id)}
        className="-mr-2 -mt-2 grid size-11 shrink-0 place-items-center rounded-control text-muted transition-colors hover:bg-surface-card hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within ToastProvider");
  }
  return context;
}

async function writeClipboard(text: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  const copied = document.execCommand("copy");
  textarea.remove();
  if (!copied) throw new Error("Copy failed");
}

export function useCopyToClipboard() {
  const { pushToast } = useToast();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!copiedKey) return;
    const timeout = window.setTimeout(() => setCopiedKey(null), 2200);
    return () => window.clearTimeout(timeout);
  }, [copiedKey]);

  const copy = useCallback(
    async (text: string, key = text, successTitle = "Copied to clipboard") => {
      try {
        await writeClipboard(text);
        setCopiedKey(key);
        pushToast({ tone: "success", title: successTitle });
        return true;
      } catch {
        pushToast({
          tone: "error",
          title: "Couldn’t copy",
          description: "Select the link and copy it manually.",
        });
        return false;
      }
    },
    [pushToast],
  );

  return { copy, copiedKey };
}
