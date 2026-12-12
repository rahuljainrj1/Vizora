import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

function Table({ className, stackOnTouch = false, scrollLabel, scrollClassName, ...props }: ComponentProps<"table"> & {
  stackOnTouch?: boolean;
  scrollLabel?: string;
  scrollClassName?: string;
}) {
  return (
    <div
      role={scrollLabel ? "region" : undefined}
      aria-label={scrollLabel}
      tabIndex={scrollLabel ? 0 : undefined}
      className={cn("vizora-table-scroll relative w-full", scrollLabel && "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-ring", scrollClassName)}
    >
      <table role={stackOnTouch ? "table" : undefined} className={cn("w-full caption-bottom text-detail", stackOnTouch && "vizora-stack-table", className)} {...props} />
    </div>
  );
}

function TableHeader({ className, ...props }: ComponentProps<"thead">) {
  return <thead className={cn("[&_tr]:border-b", className)} {...props} />;
}

function TableBody({ className, ...props }: ComponentProps<"tbody">) {
  return <tbody className={cn("[&_tr:last-child]:border-0", className)} {...props} />;
}

function TableRow({ className, ...props }: ComponentProps<"tr">) {
  return <tr className={cn("border-b border-hairline", className)} {...props} />;
}

function TableHead({ className, ...props }: ComponentProps<"th">) {
  return <th className={cn("h-9 px-(--vizora-table-cell-inline) text-left align-middle text-caption font-medium", className)} {...props} />;
}

function TableCell({ className, label, children, ...props }: ComponentProps<"td"> & { label?: string }) {
  return (
    <td role={label ? "cell" : undefined} className={cn("px-(--vizora-table-cell-inline) py-(--vizora-table-cell-block) align-middle", className, label && "touch-layout:whitespace-normal touch-layout:px-0")} {...props}>
      {label ? <>
        <span aria-hidden="true" className="vizora-table-label">{label}</span>
        <div className="min-w-0">{children}</div>
      </> : children}
    </td>
  );
}

export { Table, TableBody, TableCell, TableHead, TableHeader, TableRow };
