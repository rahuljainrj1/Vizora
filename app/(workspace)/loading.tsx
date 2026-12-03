import { Skeleton } from "@/components/ui/skeleton";

export default function WorkspaceLoading() {
  return (
    <div role="status" className="grid gap-4 p-4 sm:p-6">
      <span className="sr-only">Loading workspace page</span>
      <Skeleton className="h-10 w-52 bg-surface-card motion-reduce:animate-none" />
      <Skeleton className="h-24 bg-surface-card motion-reduce:animate-none" />
      <Skeleton className="h-48 bg-surface-card motion-reduce:animate-none" />
    </div>
  );
}
