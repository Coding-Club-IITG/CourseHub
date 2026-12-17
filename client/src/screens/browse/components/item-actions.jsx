import { useState, useRef, useEffect, useId } from "react";
import { ActionDialog } from "../../../components/ui/dialog";
import "./item-actions.scss";

export function ItemActions({ name, actions }) {
  const [open, setOpen] = useState(false);
  const toggle = useRef(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    function outside(event) {
      if (!toggle.current?.parentElement.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  function close() {
    setOpen(false);
    toggle.current.focus();
  }
  return (
    <div
      className="item-actions"
      onKeyDown={(e) => {
        if (open && e.key === "Escape") close();
      }}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget))
          setOpen(false);
      }}
    >
      <button
        type="button"
        ref={toggle}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={`Actions for ${name}`}
        onClick={() => setOpen(!open)}
      >
        •••
      </button>
      {open && (
        <div id={id} className="item-options">
          {Object.entries(actions).map(
            ([label, action]) =>
              action && (
                <button
                  key={label}
                  type="button"
                  onClick={() => {
                    close();
                    action();
                  }}
                >
                  {label}
                </button>
              ),
          )}
        </div>
      )}
    </div>
  );
}

export function RenameDialog({ kind, initialName, onSave, onCancel }) {
  const [name, setName] = useState(initialName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const id = useId();
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      if (kind === "file" && /[\\/:*?"<>|]/.test(name)) {
        setError("Use a file name without slashes or reserved punctuation.");
        setBusy(false);
        return;
      }
      await onSave(name.trim());
      onCancel();
    } catch (error) {
      setError(
        error.response?.data?.message ||
          `Couldn’t rename the ${kind}. Try again.`,
      );
      setBusy(false);
    }
  };
  return (
    <ActionDialog
      title={`Rename ${kind}`}
      confirm="Rename"
      pending="Saving…"
      onConfirm={save}
      onCancel={onCancel}
      disabled={!name.trim() || name.trim() === initialName}
      busy={busy}
      error={error}
    >
      <label htmlFor={id}>New name</label>
      <input
        id={id}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onFocus={(e) => e.target.select()}
        disabled={busy}
        maxLength={kind === "file" ? 200 : undefined}
      />
    </ActionDialog>
  );
}
