import { useState } from "react";
import { Modal, ModalHeader, ModalBody, ModalFooter } from "./ui/modal";
import { Alert, AlertTitle, AlertDescription } from "./ui/alert";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { analyzeCourses } from "@/lib/course-csv";
import { bulkSyncCourses } from "@/apis/courses";

export default function CourseImport({ courses, onSync, onClose }) {
  const [plan, setPlan] = useState(null);
  const [results, setResults] = useState(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const total = plan
    ? plan.missingCourses.length + plan.nameConflicts.length
    : 0;
  async function preview(e) {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = "";
    setError("");
    setBusy(true);
    try {
      setPlan(analyzeCourses(await file.text(), courses));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function sync() {
    if (busy || !total) return;
    setBusy(true);
    setProgress(0);
    try {
      const report = await bulkSyncCourses(plan, setProgress);
      setResults(report);
    } catch {
      setError("Sync interrupted. Reload the course list before retrying.");
    } finally {
      setBusy(false);
      onSync();
    }
  }
  const failures = results?.errors.length;
  const title = results
    ? failures
      ? failures === total
        ? "Sync failed"
        : "Some courses failed"
      : "Sync complete"
    : plan
      ? "Review course import"
      : "Import courses";
  return (
    <Modal label={title} busy={busy} onClose={onClose}>
      <ModalHeader>{title}</ModalHeader>
      <ModalBody>
        {error && <Alert variant="destructive">{error}</Alert>}
        {!plan ? (
          <>
            <label htmlFor="course-csv">
              Include <strong>code</strong> and <strong>name</strong> columns.
              Use one row per course. Review new courses and changed names
              before saving.
            </label>
            <Input
              id="course-csv"
              type="file"
              accept=".csv"
              disabled={busy}
              onChange={preview}
              className="mt-3"
            />
          </>
        ) : results ? (
          <Alert
            variant={
              failures
                ? failures === total
                  ? "destructive"
                  : "warning"
                : "success"
            }
          >
            <AlertTitle>
              {results.created.length} created · {results.updated.length}{" "}
              updated · {plan.skipped} unchanged
            </AlertTitle>
            {!!failures && (
              <AlertDescription>
                Failed ({failures}):{" "}
                {results.errors.map((item) => item.course.code).join(", ")}.
                Check these rows and select the CSV again. Matching courses will
                be skipped.
              </AlertDescription>
            )}
          </Alert>
        ) : (
          <div className="space-y-3">
            <p>
              {plan.missingCourses.length} new · {plan.nameConflicts.length} to
              rename · {plan.skipped} unchanged
            </p>
            {plan.missingCourses.length > 0 && (
              <h3 className="font-bold text-foreground">New courses</h3>
            )}
            <ul>
              {plan.missingCourses.map((c) => (
                <li key={c.code}>
                  <strong>{c.code}</strong> · {c.name}
                </li>
              ))}
            </ul>
            {!!plan.nameConflicts.length && (
              <Alert variant="warning">
                <AlertTitle>Names to replace</AlertTitle>
                <ul>
                  {plan.nameConflicts.map((c) => (
                    <li key={c.code}>
                      <strong>{c.code}</strong> · {c.oldName} → {c.csvName}
                    </li>
                  ))}
                </ul>
              </Alert>
            )}
          </div>
        )}
      </ModalBody>
      <ModalFooter>
        <Button variant="outline" onClick={onClose} disabled={busy}>
          {results ? "Close" : "Cancel"}
        </Button>
        {total > 0 && !results && !error && (
          <Button disabled={busy} onClick={sync} aria-live="polite">
            {busy
              ? progress + "/" + total + " processed"
              : `Apply ${total} ${total === 1 ? "change" : "changes"}`}
          </Button>
        )}
      </ModalFooter>
    </Modal>
  );
}
