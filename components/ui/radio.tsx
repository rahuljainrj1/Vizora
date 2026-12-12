import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Radio({ className, ...props }: Omit<ComponentProps<"input">, "type">) {
  return <input {...props} type="radio" className={cn(
    "size-4 shrink-0 accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring disabled:opacity-60",
    className,
  )} />;
}
