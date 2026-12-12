import * as React from "react";
import { cn } from "@/lib/utils";

export function Badge({
  className,
  variant = "default",
  size = "default",
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & {
  size?: "default" | "compact";
  variant?: "default" | "outline" | "accent" | "success" | "warning" | "danger";
}) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center rounded-badge border text-caption font-semibold tracking-[0.01em] [overflow-wrap:anywhere]",
        size === "compact" ? "px-2 py-0.5" : "px-2.5 py-1",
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
