import { useEffect, useState } from "react";

// Fetch impact only while a destructive dialog is open. The server derives
// the target again at confirmation and rejects a changed revision.
export function useDeletion(base, type, id) {
  const url = id && type ? `${base}/node/${type}/${id}` : null;
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    fetch(url, { credentials: "include", signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then((impact) => {
        if (!controller.signal.aborted) setResult({ url, impact });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ url, failed: true });
      });
    return () => controller.abort();
  }, [url]);

  const current = result?.url === url ? result : null;
  const data = current?.impact;
  const count = (number, label) =>
    number + " " + label + (number === 1 ? "" : "s");
  const description = data
    ? `This permanently deletes ${count(data.files, "file")} and ${count(data.folders, "folder")} everywhere. Affected courses include ${data.courses.join(", ") || "no linked course"}.`
    : current?.failed
      ? "Couldn’t check the affected courses. Close this dialog and try again."
      : "Checking affected courses…";

  async function remove({ reason, pendingName } = {}) {
    if (!data?.revision) throw new Error("Review the deletion first");
    const response = await fetch(url, {
      method: "DELETE",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ revision: data.revision, reason, pendingName }),
    });
    if (!response.ok) throw new Error("Review the item again");
    return response.json();
  }
  return { description, ready: Boolean(data?.revision), remove };
}

export function removalMessage(result, kind) {
  return (
    kind +
    " removed from all affected courses." +
    (result?.cleanupPending ? " Storage cleanup queued." : "")
  );
}
