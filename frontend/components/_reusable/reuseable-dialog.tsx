"use client";

import { useRef } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

interface ReusableDialogProps extends React.PropsWithChildren {
  title: string;
  isOpen: boolean;
  canCancel?: boolean;
  canClose?: boolean;
  onClose: () => void;
  onCancel: () => void;
  onConfirm: React.MouseEventHandler<HTMLButtonElement>;
  cancelText?: string;
  confirmText?: string;
  confirmDisabled?: boolean;
  contentClassName?: string;
  focusTitleOnOpen?: boolean;
  onCloseAutoFocus?: (event: Event) => void;
}

export const ReusableDialog = ({
  title,
  isOpen,
  onClose,
  onConfirm,
  canCancel = true,
  canClose = true,
  onCancel,
  cancelText = "Cancel",
  confirmText = "OK",
  confirmDisabled = false,
  contentClassName,
  focusTitleOnOpen = false,
  onCloseAutoFocus,
  children,
}: ReusableDialogProps) => {
  const titleRef = useRef<HTMLHeadingElement>(null);

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent
        showCloseButton={canClose}
        className={contentClassName}
        onCloseAutoFocus={onCloseAutoFocus}
        onOpenAutoFocus={focusTitleOnOpen ? (event) => {
          if (titleRef.current) {
            event.preventDefault();
            titleRef.current.focus();
          }
        } : undefined}
      >
        <DialogHeader>
          <DialogTitle
            ref={focusTitleOnOpen ? titleRef : undefined}
            tabIndex={focusTitleOnOpen ? -1 : undefined}
          >
            {title}
          </DialogTitle>
        </DialogHeader>

        {children}

        <DialogFooter>
          {canCancel && (
            <Button type="button" variant="outline" onClick={onCancel}>
              {cancelText}
            </Button>
          )}
          <Button type="button" onClick={onConfirm} disabled={confirmDisabled} className="btn btn-primary">
            {confirmText}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
