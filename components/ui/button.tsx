import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] border text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default:
          "border-m-blue-dark bg-m-blue-dark text-on-primary hover:border-m-red hover:bg-m-red",
        ink:
          "rounded-[4px] border-ink bg-ink text-on-primary hover:border-body-strong hover:bg-body-strong",
        outline:
          "border-hairline bg-transparent text-ink hover:border-ink hover:bg-surface-card",
        secondary:
          "border-hairline bg-surface-card text-ink hover:border-ink hover:bg-surface-elevated",
        ghost:
          "border-transparent bg-transparent text-body hover:bg-surface-card hover:text-ink",
        danger:
          "border-m-red bg-transparent text-ink hover:bg-m-red hover:text-ink",
      },
      size: {
        default: "px-6",
        sm: "h-10 px-4 text-xs",
        icon: "h-11 w-11 rounded-full border-hairline bg-surface-card p-0",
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
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";

export { buttonVariants };
