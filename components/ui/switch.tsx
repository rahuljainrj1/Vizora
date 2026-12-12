"use client";

import * as React from "react";
import * as SwitchPrimitive from "@radix-ui/react-switch";
import { cn } from "@/lib/utils";

export const Switch = React.forwardRef<
  React.ElementRef<typeof SwitchPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof SwitchPrimitive.Root>
>(({ className, ...props }, ref) => (
  <SwitchPrimitive.Root
    className={cn(
      "group peer inline-flex h-7 w-12 touch-layout:min-h-(--vizora-touch-size) shrink-0 cursor-pointer items-center rounded-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:cursor-not-allowed disabled:opacity-50",
      className,
    )}
    {...props}
    ref={ref}
  >
    <span className="flex h-7 w-full items-center rounded-control border border-hairline-strong bg-surface-card transition-colors group-hover:border-ink group-data-[state=checked]:border-ink group-data-[state=checked]:bg-ink">
      <SwitchPrimitive.Thumb className="pointer-events-none block size-5 translate-x-1 rounded-sm bg-ink transition-transform motion-reduce:transition-none data-[state=checked]:translate-x-6 data-[state=checked]:bg-on-primary" />
    </span>
  </SwitchPrimitive.Root>
));
Switch.displayName = SwitchPrimitive.Root.displayName;
