"use client";

import { useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancel",
  busy = false,
  error,
  children,
  onCancel,
  onConfirm,
  restoreFocus,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  busy?: boolean;
  error?: string;
  children?: ReactNode;
  onCancel: () => void;
  onConfirm: () => void;
  restoreFocus: () => void;
}) {
  const cancel = useRef<HTMLButtonElement>(null);

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next && !busy) onCancel(); }}>
      <DialogContent
        role="alertdialog"
        className="max-w-md gap-0"
        showClose={false}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          cancel.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          restoreFocus();
        }}
      >
        <DialogHeader className="pe-(--vizora-dialog-padding)">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="[overflow-wrap:anywhere]">{description}</DialogDescription>
        </DialogHeader>
        {children || error ? (
          <div className="grid gap-3 p-(--vizora-dialog-padding)">
            {children}
            {error && <p role="alert" className="text-detail text-danger">{error}</p>}
          </div>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2 border-t border-hairline p-(--vizora-dialog-padding)">
          <Button ref={cancel} type="button" variant="outline" disabled={busy} onClick={onCancel}>{cancelLabel}</Button>
          <Button type="button" variant="danger" loading={busy} onClick={onConfirm}>{confirmLabel}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
