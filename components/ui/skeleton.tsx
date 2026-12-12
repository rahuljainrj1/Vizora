import { cn } from "@/lib/utils"

function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...props}
      aria-hidden="true"
      className={cn("relative overflow-hidden rounded-md bg-surface-elevated",
        "after:absolute after:inset-0 after:-translate-x-full after:animate-[ui-shimmer_1.6s_infinite] after:bg-gradient-to-r after:from-transparent after:via-surface-soft/70 after:to-transparent motion-reduce:after:animate-none",
        className)}
    />
  )
}

export { Skeleton }
