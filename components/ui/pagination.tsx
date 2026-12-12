import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function Pagination({
  label, offset, pageSize, total, disabled, onPageChange, summary, className,
}: {
  label: string;
  offset: number;
  pageSize: number;
  total: number;
  disabled?: boolean;
  onPageChange: (offset: number) => void;
  summary?: ReactNode;
  className?: string;
}) {
  if (total <= pageSize && offset === 0) return null;

  return (
    <nav aria-label={label} className={cn("flex flex-wrap items-center justify-between gap-3 text-caption text-muted", className)}>
      {summary}
      <div className="ms-auto flex flex-wrap items-center gap-2">
        <Button type="button" variant="chip" size="chip" disabled={disabled || offset === 0} onClick={() => onPageChange(Math.max(0, offset - pageSize))}>Previous</Button>
        <span aria-live="polite">Page {Math.floor(offset / pageSize) + 1}</span>
        <Button type="button" variant="chip" size="chip" disabled={disabled || offset + pageSize >= total} onClick={() => onPageChange(offset + pageSize)}>Next</Button>
      </div>
    </nav>
  );
}
