import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { LoaderCircle } from "lucide-react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-control border text-[13px] font-semibold transition-[color,background-color,border-color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:pointer-events-none disabled:opacity-50 aria-busy:cursor-wait",
  {
    variants: {
      variant: {
        default:
          "border-accent bg-accent text-on-primary shadow-xs hover:border-accent-hover hover:bg-accent-hover",
        ink:
          "border-ink bg-ink text-on-primary shadow-xs hover:border-body-strong hover:bg-body-strong",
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
        default: "px-5",
        sm: "min-h-11 px-4 text-xs",
        icon: "size-11 rounded-control border-hairline bg-surface-card p-0",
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

export { buttonVariants };
