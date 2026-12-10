import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { LoaderCircle } from "lucide-react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-control border text-[13px] font-semibold transition-[color,background-color,border-color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:pointer-events-none disabled:opacity-50 aria-busy:cursor-wait",
  {
    variants: {
      variant: {
        default:
          "border-accent bg-accent text-accent-foreground shadow-xs hover:border-accent-hover hover:bg-accent-hover",
        warm:
          "border-transparent bg-[var(--accent-tan)] text-accent-foreground hover:bg-[var(--accent-tan-hover)]",
        chip: "border-hairline bg-surface-elevated text-ink hover:border-hairline-strong hover:bg-surface-card",
        ink:
          "border-[var(--btn-dark)] bg-[var(--btn-dark)] text-on-primary shadow-xs hover:border-[var(--btn-dark-hover)] hover:bg-[var(--btn-dark-hover)]",
        outline:
          "border-hairline bg-surface-soft text-ink shadow-xs hover:border-hairline-strong hover:bg-surface-card",
        secondary:
          "border-hairline bg-surface-card text-ink hover:border-hairline-strong hover:bg-surface-elevated",
        ghost:
          "border-transparent bg-transparent text-body hover:bg-surface-card hover:text-ink",
        danger:
          "border-danger/30 bg-transparent text-danger hover:border-danger hover:bg-danger-soft",
      },
      size: {
        default: "min-h-11 px-5",
        compact: "vizora-control min-h-(--vizora-compact-size) gap-1.5 rounded-(--vizora-radius-pill) px-3.5 text-(length:--vizora-compact-text) [&_svg]:size-3.5",
        sm: "min-h-11 px-4 text-xs",
        chip: "vizora-control min-h-7 touch-layout:min-h-(--vizora-touch-size) gap-1.5 px-2.5 text-xs [&_svg]:size-3.5",
        icon: "size-11 min-h-11 rounded-control border-hairline bg-surface-card p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    { className, variant, size, asChild = false, loading = false, disabled, children, ...props },
    ref,
  ) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        {...props}
      >
        {asChild ? (
          children
        ) : (
          <>
            {loading ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            ) : null}
            {children}
          </>
        )}
      </Comp>
    );
  },
);
Button.displayName = "Button";

export function FilterPill({ active, className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { active: boolean }) {
  return <Button
    type="button"
    variant={active ? "ink" : "outline"}
    size="chip"
    aria-pressed={active}
    className={cn("rounded-(--vizora-radius-chip) shadow-none", className)}
    {...props}
  />;
}

export { buttonVariants };
