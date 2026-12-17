import { visibleFilename } from "../../utils/format-file";
import { useState } from "react";
import { verifyFile, unverifyFile } from "../../api/file";
import { toast } from "../../feedback";
import { ActionDialog } from "./dialog";

export function FileReviewDialog({
  action,
  file,
  folderId,
  courseCode,
  onReviewed,
  onCancel,
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const deleting = action === "delete";
  const verb = deleting ? "Delete" : "Verify";
  const review = async () => {
    setBusy(true);
    setError("");
    try {
      if (deleting) await unverifyFile(file._id, file.fileId, folderId);
      else await verifyFile(file._id);
    } catch {
      setError(`Couldn’t ${action} this file. Try again.`);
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
          ? "This permanently deletes the file. This cannot be undone."
          : "Students with access to this course will be able to see the file."
      }
      tone={deleting ? "danger" : "success"}
      confirm={verb}
      pending={deleting ? "Deleting…" : "Verifying…"}
      busy={busy}
      error={error}
      onConfirm={review}
      onCancel={onCancel}
    />
  );
}
