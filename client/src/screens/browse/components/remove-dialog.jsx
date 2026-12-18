import { useDispatch } from "react-redux";
import { InvalidateCourses } from "../../../actions/file-browser-actions";
import { useDeletion } from "../../../../../ui/deletion";
import serverRoot from "../../../api/server";
import { useState } from "react";
import { ActionDialog } from "../../../components/ui/dialog";

export function RemoveDialog({ item, kind, courseCode, onCancel, onConfirm }) {
  const dispatch = useDispatch();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const deletion = useDeletion(serverRoot + "/api/folder", "folder", item._id);

  const remove = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await deletion.remove();
      dispatch(
        InvalidateCourses(result.courses.filter((code) => code !== courseCode)),
      );
      await onConfirm(result);
    } catch {
      setBusy(false);
      setError(`Couldn’t remove the ${kind}. Close and review it again.`);
    }
  };

  return (
    <ActionDialog
      context={courseCode}
      title={`Delete ${kind} “${item.name}”?`}
      description={deletion.description}
      tone="danger"
      confirm="Delete"
      pending="Deleting…"
      disabled={!deletion.ready}
      busy={busy}
      error={error}
      onConfirm={remove}
      onCancel={onCancel}
    />
  );
}
