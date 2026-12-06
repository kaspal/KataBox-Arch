// A9: the panel an AI answer opens in from the toolbar. Docked on the right and non-modal (D26),
// so the cards it points at stay in view: clicks on the canvas keep it open; Escape or the close
// button shut it.
import type { ReactNode } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function AiDock({
  open,
  onOpenChange,
  title,
  description,
  testId,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  testId: string;
  children: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} modal={false}>
      <DialogContent
        overlay={false}
        onInteractOutside={(e) => e.preventDefault()}
        className="top-20 right-4 left-auto max-h-[calc(100vh-6rem)] w-[min(36rem,calc(100vw-2rem))] translate-x-0 translate-y-0 overflow-y-auto data-[state=closed]:zoom-out-100 data-[state=open]:zoom-in-100 sm:max-w-none"
        data-testid={testId}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {open && children}
      </DialogContent>
    </Dialog>
  );
}
