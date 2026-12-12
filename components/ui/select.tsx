import * as React from "react";
import { formControlClass } from "@/components/ui/form-control";
import { cn } from "@/lib/utils";

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.ComponentProps<"select">
>(({ className, children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      formControlClass,
      "min-h-(--vizora-touch-size) px-3.5 py-2.5 pr-9",
      className,
    )}
    {...props}
  >
    {children}
  </select>
));
Select.displayName = "Select";
