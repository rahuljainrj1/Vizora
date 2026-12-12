"use client";

import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import { Check, Minus } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Checkbox({ className, ...props }: ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        "group grid size-5 touch-layout:size-(--vizora-touch-size) shrink-0 place-items-center rounded-control transition-colors hover:bg-surface-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <span className="grid size-4 place-items-center rounded-sm border border-hairline-strong bg-surface-soft group-data-[state=checked]:border-accent group-data-[state=checked]:bg-accent group-data-[state=indeterminate]:border-accent group-data-[state=indeterminate]:bg-accent">
        <CheckboxPrimitive.Indicator data-slot="checkbox-indicator" className="text-accent-foreground">
          <Check className="size-3 group-data-[state=indeterminate]:hidden" aria-hidden="true" />
          <Minus className="hidden size-3 group-data-[state=indeterminate]:block" aria-hidden="true" />
        </CheckboxPrimitive.Indicator>
      </span>
    </CheckboxPrimitive.Root>
  );
}
