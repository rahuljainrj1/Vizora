import { Slot } from "@radix-ui/react-slot";
import * as React from "react";
import { cn } from "@/lib/utils";

export function Card({ className, asChild = false, interactive = false, ...props }: React.HTMLAttributes<HTMLElement> & {
  asChild?: boolean;
  interactive?: boolean;
}) {
  const Component = asChild ? Slot : "div";
  return (
    <Component
      className={cn(
        "rounded-panel border border-hairline bg-surface-soft text-ink shadow-xs",
        interactive && "text-left transition-colors hover:border-hairline-strong focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:outline-none active:shadow-none disabled:opacity-50 aria-expanded:border-accent aria-expanded:ring-1 aria-expanded:ring-accent motion-reduce:transition-none",
        className,
      )}
      {...props}
    />
  );
}

export function CardHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("grid gap-1 p-(--vizora-card-padding)", className)} {...props} />;
}

export function CardTitle({
  className,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={cn("text-h4 font-semibold leading-6 tracking-[-0.02em] text-ink", className)}
      {...props}
    />
  );
}

export function CardDescription({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("text-detail leading-6 text-muted", className)} {...props} />;
}

export function CardContent({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("p-(--vizora-card-padding) pt-0", className)} {...props} />;
}

export function CardFooter({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 border-t border-hairline p-(--vizora-card-padding) sm:flex-row",
        className,
      )}
      {...props}
    />
  );
}
