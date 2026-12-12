import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { LoaderCircle } from "lucide-react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-control text-center [overflow-wrap:anywhere] border text-action font-semibold transition-[color,background-color,border-color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:pointer-events-none disabled:opacity-50 aria-busy:cursor-wait active:enabled:shadow-none active:enabled:brightness-95 motion-reduce:transition-none [&_svg]:shrink-0",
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
        link: "border-transparent bg-transparent text-accent underline-offset-4 hover:underline active:text-accent-hover",
        danger:
          "border-danger/30 bg-transparent text-danger hover:border-danger hover:bg-danger-soft",
      },
      size: {
        default: "min-h-(--vizora-touch-size) px-5",
        compact: "min-h-(--vizora-compact-size) gap-2 rounded-(--vizora-radius-pill) px-3 [&_svg]:size-3.5",
        sm: "min-h-(--vizora-touch-size) px-4",
        chip: "min-h-7 touch-layout:min-h-(--vizora-touch-size) gap-2 px-2 [&_svg]:size-3.5",
        icon: "size-(--vizora-touch-size) shrink-0 p-0 [&_svg]:size-4",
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
    const isDisabled = disabled || loading;
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
        disabled={isDisabled}
        aria-busy={loading || props["aria-busy"]}
      >
        {asChild ? (
          children
        ) : (
          <>
            {loading ? (
              <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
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
