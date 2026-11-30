import * as React from "react";
import { cn } from "@/lib/utils";

export function Badge({
  className,
  variant = "default",
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & {
  variant?: "default" | "outline" | "accent" | "success" | "warning" | "danger";
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-badge border px-2.5 py-1 text-[11px] font-semibold leading-4 tracking-[0.01em]",
        variant === "default" &&
          "border-hairline bg-surface-card text-body-strong",
        variant === "outline" && "border-hairline bg-transparent text-body",
        variant === "accent" && "border-accent-border bg-accent-soft text-accent",
        variant === "success" && "border-success/20 bg-success-soft text-success",
        variant === "warning" && "border-warning/20 bg-warning-soft text-warning",
        variant === "danger" && "border-danger/20 bg-danger-soft text-danger",
        className,
      )}
      {...props}
    />
  );
}
