import * as React from "react";
import { formControlClass } from "@/components/ui/form-control";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => (
    <input
      type={type}
      className={cn(
        formControlClass,
        "min-h-(--vizora-touch-size) px-3.5 py-2.5 placeholder:text-muted",
        className,
      )}
      ref={ref}
      {...props}
    />
  ),
);
Input.displayName = "Input";
