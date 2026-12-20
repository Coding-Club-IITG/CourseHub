import { useId, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import "../../../../ui/dialog.css";
import "./dialog.scss";

export function Dialog({
  ignoreBackdrop = false,
  titleId,
  descriptionId,
  onClose,
  busy,
  children,
  className = "",
}) {
  const ref = useRef(null);
  const backdrop = useRef(false);

  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return createPortal(
    <dialog
      className={`ch-dialog ${className}`}
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      aria-busy={busy}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      onPointerDown={(event) => {
        backdrop.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        event.stopPropagation();
        if (
          !ignoreBackdrop &&
          backdrop.current &&
          event.target === event.currentTarget &&
          !busy
        )
          onClose();
      }}
    >
      {children}
    </dialog>,
    document.body,
  );
}

export function ActionDialog({
  title,
  context,
  description,
  children,
  confirm,
  pending,
  tone = "primary",
  onConfirm,
  onCancel,
  disabled,
  busy,
  error,
}) {
  const titleId = useId();
  const descriptionId = useId();

  return (
    <Dialog
      titleId={titleId}
      descriptionId={description ? descriptionId : undefined}
      onClose={onCancel}
      busy={busy}
    >
      <form
        className="ch-dialog-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!disabled && !busy) onConfirm();
        }}
      >
        {context && <div className="ch-dialog-context">{context}</div>}
        <h2 id={titleId}>{title}</h2>
        {description && <p id={descriptionId}>{description}</p>}
        {children}
        {error && (
          <p className="ch-dialog-error" role="alert">
            {error}
          </p>
        )}
        <div className="ch-dialog-actions">
          <button
            className="ch-action secondary"
            type="button"
            disabled={busy}
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            className={`ch-action ${tone}`}
            type="submit"
            disabled={busy || disabled}
          >
            {busy ? pending : confirm}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
