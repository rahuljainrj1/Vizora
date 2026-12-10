import * as React from "react";
import { cn } from "@/lib/utils";

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.ComponentProps<"select">
>(({ className, children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      "vizora-control min-h-11 w-full rounded-control border border-hairline bg-surface-soft px-3.5 py-2.5 pr-9 font-normal text-ink shadow-xs outline-none transition-[color,background-color,border-color,box-shadow] duration-150 hover:border-hairline-strong focus:border-accent focus:ring-2 focus:ring-focus-ring disabled:cursor-not-allowed disabled:bg-surface-card disabled:opacity-60 aria-[invalid=true]:border-danger aria-[invalid=true]:focus:ring-danger/20",
      className,
    )}
    {...props}
  >
    {children}
  </select>
));
Select.displayName = "Select";
