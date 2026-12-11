"use client";

import { Check, ChevronDown } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

export type PickerOption = {
  value: string;
  label: string;
  meta?: string;
};

export function Picker({
  label,
  value,
  options,
  onChange,
  placeholder = "Select",
  className,
  id,
  disabled = false,
  invalid = false,
  describedBy,
}: {
  label: string;
  value: string;
  options: PickerOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  id?: string;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const generatedId = React.useId();
  const selected = options.find((option) => option.value === value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          id={id ?? generatedId}
          disabled={disabled}
          data-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={cn(
            "group flex min-h-14 w-full items-center justify-between gap-3 rounded-control border border-hairline bg-surface-soft px-4 text-left shadow-xs outline-none transition-[color,background-color,border-color,box-shadow] duration-150 hover:border-hairline-strong focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-focus-ring disabled:cursor-not-allowed disabled:bg-surface-card disabled:opacity-60 data-[invalid=true]:border-danger",
            className,
          )}
          aria-label={label}
        >
          <span className="min-w-0">
            <span className="block text-caption font-semibold uppercase tracking-[0.14em] text-muted">
              {label}
            </span>
            <span className="mt-0.5 block truncate text-reading font-medium text-ink">
              {selected?.label ?? placeholder}
            </span>
          </span>
          <ChevronDown
            aria-hidden="true"
            className={cn(
              "h-4 w-4 shrink-0 text-body transition-transform duration-150",
              open ? "rotate-180" : "",
            )}
          />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="max-h-72 w-[var(--radix-popover-trigger-width)] overflow-y-auto rounded-control shadow-overlay"
      >
        {options.map((option) => {
          const active = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => {
                onChange(option.value);
                setOpen(false);
              }}
              aria-pressed={active}
              className={cn(
                "flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-detail transition-colors hover:bg-surface-card focus-visible:outline-2 focus-visible:outline-accent",
                active ? "bg-accent-soft text-ink" : "text-body",
              )}
            >
              <span className="min-w-0">
                <span className="block truncate font-medium">{option.label}</span>
                {option.meta ? (
                  <span className="mt-0.5 block text-caption text-muted">
                    {option.meta}
                  </span>
                ) : null}
              </span>
              {active ? <Check className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" /> : null}
            </button>
          );
        })}
      </PopoverContent>
    </Popover>
  );
}
