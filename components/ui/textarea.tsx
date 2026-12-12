import * as React from "react";
import { formControlClass } from "@/components/ui/form-control";
import { cn } from "@/lib/utils";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.ComponentProps<"textarea">
>(({ className, ...props }, ref) => (
  <textarea
    className={cn(
      formControlClass,
      "min-h-28 resize-y px-3.5 py-3 placeholder:text-muted",
      className,
    )}
    ref={ref}
    {...props}
  />
));
Textarea.displayName = "Textarea";
