import { cn } from "@/lib/utils";

import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "./button";
import "../../../../ui/dialog.css";

function Modal({ isOpen, ...props }) {
  return isOpen ? <ModalPanel {...props} /> : null;
}

function ModalPanel({ onClose, busy, children, label, panelClassName }) {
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
      <div className={cn("relative p-5 sm:p-6", panelClassName)}>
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
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const submit = async () => {
    if (busy) return;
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
    <Modal isOpen label={title} onClose={onCancel} busy={busy}>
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
          disabled={busy}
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
      className={cn("text-2xl font-bold text-gray-900 mb-4", className)}
      {...props}
    >
      {children}
    </div>
  );
}

function ModalBody({ children, className, ...props }) {
  return (
    <div className={cn("text-sm text-gray-600", className)} {...props}>
      {children}
    </div>
  );
}

function ModalFooter({ children, className, ...props }) {
  return (
    <div
      className={cn("mt-4 flex flex-wrap justify-end gap-2", className)}
      {...props}
    >
      {children}
    </div>
  );
}

function ModalCloseButton({ onClose, className, ...props }) {
  return (
    <button
      onClick={onClose}
      aria-label="Close"
      className={cn(
        "absolute top-3 right-3 text-gray-600 hover:text-gray-900 text-xl font-bold w-11 h-11 flex items-center justify-center rounded-full hover:bg-gray-100 transition-colors",
        className,
      )}
      {...props}
    >
      ✕
    </button>
  );
}

export { Modal, ModalHeader, ModalBody, ModalFooter, ModalCloseButton };
