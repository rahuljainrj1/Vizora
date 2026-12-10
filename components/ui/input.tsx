import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => (
    <input
      type={type}
      className={cn(
        "vizora-control flex min-h-11 w-full rounded-control border border-hairline bg-surface-soft px-3.5 py-2.5 font-normal text-ink shadow-xs outline-none transition-[color,background-color,border-color,box-shadow] duration-150 placeholder:text-muted hover:border-hairline-strong focus:border-accent focus:ring-2 focus:ring-focus-ring disabled:cursor-not-allowed disabled:bg-surface-card disabled:opacity-60 aria-[invalid=true]:border-danger aria-[invalid=true]:focus:ring-danger/20",
        className,
      )}
      ref={ref}
      {...props}
    />
  ),
);
Input.displayName = "Input";
