"use client";

import * as Select from "@radix-ui/react-select";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import { formControlClass } from "@/components/ui/form-control";
import { cn } from "@/lib/utils";

type Option = { value: string; label: string };

export function OptionSelect({ label, value, onValueChange, options, className, disabled, placeholder, wrapLabel = false }: {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  options: readonly Option[];
  className?: string;
  disabled?: boolean;
  placeholder?: string;
  wrapLabel?: boolean;
}) {
  return (
    <Select.Root disabled={disabled} value={value} onValueChange={onValueChange}>
      <Select.Trigger
        aria-label={label}
        className={cn(
          formControlClass,
          "flex min-h-(--vizora-touch-size) items-center justify-between gap-2 px-3 text-left data-[state=open]:border-hairline-strong [&>span:first-child]:min-w-0",
          wrapLabel
            ? "gap-1 px-2 py-1 [&>span:first-child]:whitespace-normal [&>span:first-child]:[overflow-wrap:anywhere]"
            : "[&>span:first-child]:truncate",
          className,
        )}
      >
        <Select.Value placeholder={placeholder} />
        <Select.Icon asChild><ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted" /></Select.Icon>
      </Select.Trigger>
      <Select.Portal container={typeof document === "undefined" ? undefined : document.fullscreenElement as HTMLElement | null}>
        <Select.Content
          position="popper"
          align="start"
          sideOffset={5}
          collisionPadding={12}
          className="z-[70] max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-control border border-hairline bg-surface-soft text-ink shadow-lg"
        >
          <Select.ScrollUpButton className="grid h-6 place-items-center"><ChevronUp className="size-4" /></Select.ScrollUpButton>
          <Select.Viewport className="p-1">
            {options.map(option => (
              <Select.Item key={option.value} value={option.value} className="relative flex min-h-9 touch-layout:min-h-(--vizora-touch-size) cursor-default items-center rounded-control py-1.5 pr-8 pl-2.5 text-detail [overflow-wrap:anywhere] outline-none data-highlighted:bg-accent-soft">
                <Select.ItemText>{option.label}</Select.ItemText>
                <Select.ItemIndicator className="absolute right-2.5"><Check aria-hidden="true" className="size-4 text-accent" /></Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
          <Select.ScrollDownButton className="grid h-6 place-items-center"><ChevronDown className="size-4" /></Select.ScrollDownButton>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
