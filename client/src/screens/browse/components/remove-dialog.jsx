import { useState } from "react";
import { ActionDialog } from "../../../components/ui/dialog";

export function RemoveDialog({ item, kind, courseCode, onCancel, onConfirm }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const shared = item.courses?.length > 1;

  const remove = async () => {
    setBusy(true);
    setError("");
    try {
      await onConfirm();
    } catch {
      setBusy(false);
      setError(`Couldn’t remove the ${kind}. Try again.`);
    }
  };

  return (
    <ActionDialog
      context={courseCode}
      title={
        shared
          ? `Remove ${item.name} from ${courseCode}?`
          : `Delete ${kind} “${item.name}”?`
      }
      description={
        shared
          ? `This ${kind} and its contents will remain available in the other courses that share it.`
          : `All files and folders in this ${kind} will be permanently deleted. This cannot be undone.`
      }
      tone="danger"
      confirm={shared ? "Remove" : "Delete"}
      pending={shared ? "Removing…" : "Deleting…"}
      busy={busy}
      error={error}
      onConfirm={remove}
      onCancel={onCancel}
    />
  );
}
