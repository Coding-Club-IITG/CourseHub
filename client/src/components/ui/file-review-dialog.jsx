import { visibleFilename } from "../../utils/format-file";
import { useState } from "react";
import { useDeletion } from "../../../../ui/deletion";
import serverRoot from "../../api/server";
import { verifyFile } from "../../api/file";
import { toast } from "../../feedback";
import { ActionDialog } from "./dialog";

export function FileReviewDialog({
  action,
  file,
  courseCode,
  onReviewed,
  onCancel,
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const deleting = action === "delete";
  const deletion = useDeletion(
    serverRoot + "/api/folder",
    "file",
    deleting ? file._id : null,
  );
  const verb = deleting ? "Delete" : "Verify";
  const review = async () => {
    setBusy(true);
    setError("");
    try {
      if (deleting) await deletion.remove();
      else await verifyFile(file._id);
    } catch {
      setError(
        deleting
          ? "Couldn’t delete this file. Close and review it again."
          : "Couldn’t verify this file. Try again.",
      );
      setBusy(false);
      return;
    }
    toast.success(deleting ? "File deleted." : "File verified.");
    onReviewed();
  };
  return (
    <ActionDialog
      context={courseCode}
      title={`${verb} “${visibleFilename(file.name)}”?`}
      description={
        deleting
          ? deletion.description
          : "Students with access to this course will be able to see the file."
      }
      tone={deleting ? "danger" : "success"}
      confirm={verb}
      pending={deleting ? "Deleting…" : "Verifying…"}
      disabled={deleting && !deletion.ready}
      busy={busy}
      error={error}
      onConfirm={review}
      onCancel={onCancel}
    />
  );
}
