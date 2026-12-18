import { useStore } from "react-redux";
import { InvalidateCourses } from "../../actions/file-browser-actions";
import { RejectionReason } from "../../../../ui/rejection-reason";
import { visibleFilename } from "../../utils/format-file";
import { useState } from "react";
import { useDeletion, removalMessage } from "../../../../ui/deletion";
import serverRoot from "../../api/server";
import { verifyFile } from "../../api/file";
import { toast } from "../../feedback";
import { ActionDialog } from "./dialog";

export function FileReviewDialog({
  action,
  inBrowse = false,
  file,
  courseCode,
  onReviewed,
  onCancel,
}) {
  const store = useStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const deleting = action === "delete";
  const rejecting = deleting && !file.isVerified;
  const [reason, setReason] = useState("");
  const deletion = useDeletion(
    serverRoot + "/api/folder",
    "file",
    deleting ? file._id : null,
  );
  const verb = rejecting ? "Reject" : deleting ? "Delete" : "Verify";
  const review = async () => {
    setBusy(true);
    setError("");
    try {
      const result = deleting
        ? await deletion.remove(
            rejecting ? { reason, pendingName: file.name } : undefined,
          )
        : await verifyFile(file);
      const browser = store.getState().fileBrowser;
      const displayed =
        browser.currentFolder?.children?.some(
          (child) => child._id === file._id,
        ) && inBrowse;
      store.dispatch(
        InvalidateCourses(
          result.courses.filter(
            (code) => !displayed || code !== browser.currentCourseCode,
          ),
        ),
      );
      if (deleting) toast.success(removalMessage(result, "File"));
    } catch {
      setError(
        deleting
          ? "Couldn’t delete this file. Close and review it again."
          : "Couldn’t verify this file. Refresh and review it again.",
      );
      setBusy(false);
      return;
    }
    if (!deleting) toast.success("File verified.");
    onReviewed();
  };
  return (
    <ActionDialog
      context={courseCode}
      title={`${verb} “${visibleFilename(file)}”?`}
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
    >
      {rejecting && <RejectionReason value={reason} onChange={setReason} />}
    </ActionDialog>
  );
}
