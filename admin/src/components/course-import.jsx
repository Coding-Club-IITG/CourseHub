import { useState } from "react";
import { Modal, ModalHeader, ModalBody, ModalFooter } from "./ui/modal";
import { Alert, AlertTitle, AlertDescription } from "./ui/alert";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { importCourses } from "@/apis/courses";

export default function CourseImport({ onSync, onClose }) {
  const [plan, setPlan] = useState(null);
  const [results, setResults] = useState(null);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");
  const [approved, setApproved] = useState([]);
  const total = plan
    ? plan.missingCourses.length + plan.fills.length + approved.length
    : 0;
  async function preview(source) {
    setFile(source);
    setError("");
    setBusy(true);
    try {
      setPlan(await importCourses(source));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function sync() {
    if (busy || !total) return;
    setBusy(true);
    try {
      const report = await importCourses(file, plan.revision, approved);
      setResults(report);
    } catch (err) {
      setError(err.message || "Reload the course list before retrying.");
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
              onChange={(e) => {
                const selected = e.target.files[0];
                e.target.value = "";
                if (selected) preview(selected);
              }}
              className="mt-3"
            />
            <div className="mt-5 space-y-2">
              <p>
                Add missing courses from the institute catalogue. Existing names
                and materials stay unchanged.
              </p>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => preview(null)}
              >
                Preview missing courses
              </Button>
            </div>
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
              updated ·{" "}
              {plan.skipped + plan.nameConflicts.length - approved.length}{" "}
              unchanged
            </AlertTitle>
            {!!failures && (
              <AlertDescription>
                Failed ({failures}):{" "}
                {results.errors
                  .map(
                    ({ course }) =>
                      "row " + course.row + " (" + course.code + ")",
                  )
                  .join(", ")}
                . Check these rows and select the CSV again. Matching courses
                will be skipped.
              </AlertDescription>
            )}
          </Alert>
        ) : (
          <div className="space-y-3">
            <p>
              {plan.missingCourses.length} new · {plan.fills.length} missing
              names · {approved.length} selected to rename ·{" "}
              {plan.skipped + plan.nameConflicts.length - approved.length}{" "}
              unchanged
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
                      <label>
                        <input
                          type="checkbox"
                          disabled={busy}
                          checked={approved.includes(c.code)}
                          onChange={(e) =>
                            setApproved(
                              e.target.checked
                                ? [...approved, c.code]
                                : approved.filter((k) => k !== c.code),
                            )
                          }
                        />{" "}
                        <strong>{c.code}</strong> · {c.displayName} →{" "}
                        {c.csvName}
                      </label>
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
              ? "Saving…"
              : `Apply ${total} ${total === 1 ? "change" : "changes"}`}
          </Button>
        )}
      </ModalFooter>
    </Modal>
  );
}
