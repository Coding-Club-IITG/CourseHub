import { FiX } from "react-icons/fi";
import { cn } from "@/lib/utils";

import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "./button";
import "../../../../ui/dialog.css";

function Modal({ onClose, busy, children, label }) {
  const ref = useRef(null);
  const outside = useRef(false);
  useLayoutEffect(() => {
    const element = ref.current;
    element.showModal();
    return () => element.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="ch-dialog"
      aria-label={label}
      aria-busy={busy}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      onPointerDown={(e) => {
        outside.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (!busy && outside.current && e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative">
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="absolute right-3 top-3"
          aria-label="Close"
          disabled={busy}
          onClick={onClose}
        >
          <FiX />
        </Button>
        {children}
      </div>
    </dialog>
  );
}

export function ConfirmDialog({
  title,
  children,
  confirm,
  onConfirm,
  onCancel,
  onSuccess,
  failure,
  positive = false,
  disabled = false,
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const submit = async () => {
    if (busy || disabled) return;
    setBusy(true);
    setFailed(false);
    let result;
    try {
      result = await onConfirm();
    } catch {
      setFailed(true);
      setBusy(false);
      return;
    }
    onSuccess(result);
  };
  return (
    <Modal label={title} onClose={onCancel} busy={busy}>
      <ModalHeader>{title}</ModalHeader>
      <ModalBody>
        {children}
        {failed && (
          <p role="alert" className="mt-3 text-danger">
            {failure}
          </p>
        )}
      </ModalBody>
      <ModalFooter>
        <Button variant="outline" disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
        <Button
          variant={positive ? "default" : "destructive"}
          disabled={busy || disabled}
          onClick={submit}
        >
          {busy ? "Processing…" : confirm}
        </Button>
      </ModalFooter>
    </Modal>
  );
}

function ModalHeader({ children, className, ...props }) {
  return (
    <div
      className={cn(
        "text-xl sm:text-2xl font-bold text-foreground ps-4 sm:ps-6 pe-16 py-5 border-b wrap-anywhere",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

function ModalBody({ children, className, ...props }) {
  return (
    <div
      className={cn(
        "text-base text-muted-foreground p-4 sm:px-6 sm:py-5 wrap-anywhere",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

function ModalFooter({ children, className, ...props }) {
  return (
    <div
      className={cn(
        "border-t p-4 sm:px-6 flex flex-wrap justify-end gap-2",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export { Modal, ModalHeader, ModalBody, ModalFooter };
