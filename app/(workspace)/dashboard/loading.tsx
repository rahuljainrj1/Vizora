import { WorkspacePage } from "@/components/app/workspace-page";
import { Skeleton } from "@/components/ui/skeleton";

export default function DashboardLoading() {
  return (
    <WorkspacePage title="Dashboard">
      <div role="status" className="mx-auto grid max-w-[100rem] gap-4 px-4 py-5 md:px-6">
        <span className="sr-only">Loading dashboard</span>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <Skeleton className="h-12 w-64 max-w-full bg-surface-card motion-reduce:animate-none" />
          <Skeleton className="h-9 w-64 max-w-full bg-surface-card motion-reduce:animate-none" />
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map(index => <Skeleton key={index} className="h-26 bg-surface-card motion-reduce:animate-none" />)}
        </div>
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <Skeleton className="h-64 bg-surface-card motion-reduce:animate-none" />
          <Skeleton className="h-64 bg-surface-card motion-reduce:animate-none" />
        </div>
        <Skeleton className="h-32 bg-surface-card motion-reduce:animate-none" />
      </div>
    </WorkspacePage>
  );
}
