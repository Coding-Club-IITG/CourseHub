import { useContext, useState } from "react";
import { Modal, ModalHeader, ModalBody, ModalFooter } from "./ui/modal";
import { Alert } from "./ui/alert";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { importCourses } from "@/apis/courses";
import { Reminders } from "@/apis/reminders";
import { dayInIndia } from "../../../ui/academic.mjs";
import CsvFile from "./csv-file";

const choices = {
  references: [
    "Update reference names",
    "Used across semesters when a course has no saved name.",
  ],
  create: [
    "Create missing courses",
    "Add new courses and their folders for the current year.",
  ],
  rename: [
    "Update existing courses",
    "Fill missing names and review each rename.",
  ],
};

function Changes({ title, rows, selected, onSelect }) {
  if (!rows.length) return null;
  return (
    <details
      open={!!selected || rows.length <= 5}
      className="rounded-lg border p-3 text-sm"
    >
      <summary className="font-bold cursor-pointer text-foreground">
        {title} · {rows.length}
      </summary>
      <ul className="max-h-52 overflow-auto mt-2 divide-y">
        {rows.map(({ row, code, previous, name }) => {
          const text = (
            <span>
              <strong>{code}</strong> · {selected && previous + " → "}
              {name}
            </span>
          );
          return (
            <li key={code} className="py-2">
              {selected ? (
                <label className="flex gap-2 items-start">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={selected.has(row)}
                    onChange={(e) => {
                      const next = new Set(selected);
                      if (e.target.checked) next.add(row);
                      else next.delete(row);
                      onSelect(next);
                    }}
                  />
                  {text}
                </label>
              ) : (
                text
              )}
            </li>
          );
        })}
      </ul>
    </details>
  );
}

export default function CourseImport({ onSync, onClose }) {
  const { refresh } = useContext(Reminders);
  const [modes, setModes] = useState({
    references: true,
    create: false,
    rename: false,
  });
  const [source, setSource] = useState("");
  const [asOf, setAsOf] = useState(dayInIndia);
  const [file, setFile] = useState(null);
  const [plan, setPlan] = useState(null);
  const [result, setResult] = useState(null);
  const [references, setReferences] = useState(new Set());
  const [courses, setCourses] = useState(new Set());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const total = plan
    ? plan.additions.length +
      plan.missingCourses.length +
      plan.fills.length +
      references.size +
      courses.size
    : 0;
  const ready =
    file &&
    Object.values(modes).some(Boolean) &&
    (!modes.references || (source.trim() && asOf && asOf <= dayInIndia()));
  function edit() {
    setPlan(null);
    setError("");
    setReferences(new Set());
    setCourses(new Set());
  }
  async function submit() {
    if (busy || !ready || (plan && !total)) return;
    setError("");
    setBusy(true);
    try {
      const response = await importCourses(file, {
        ...modes,
        ...(modes.references && { source: source.trim(), asOf }),
        ...(plan && {
          revision: plan.revision,
          approvedReferences: [...references],
          approvedCourses: [...courses],
        }),
      });
      if (plan) setResult(response);
      else setPlan(response);
    } catch (err) {
      edit();
      setError(err.message);
    } finally {
      setBusy(false);
      if (plan) {
        refresh();
        onSync();
      }
    }
  }
  const title = result
    ? result.errors.length
      ? "Review import errors"
      : "Import complete"
    : plan
      ? "Review course import"
      : "Import courses";
  return (
    <Modal label={title} busy={busy} onClose={onClose}>
      <ModalHeader>{title}</ModalHeader>
      <ModalBody className="grid gap-3 min-w-0">
        {error && <Alert variant="destructive">{error}</Alert>}
        <fieldset
          disabled={busy || !!plan}
          className={plan ? "hidden" : "grid gap-3 min-w-0"}
        >
          <p className="text-sm">
            Use one row per course with <strong>code</strong> and{" "}
            <strong>name</strong> columns.
          </p>
          <CsvFile
            name="titles"
            header="code,name"
            examples={[
              "CS101,Introduction to Programming",
              "MA102,Linear Algebra",
            ]}
            onChange={([first]) => setFile(first)}
          />
          <div className="grid gap-3 border-t pt-3">
            {Object.entries(choices).map(([key, [label, detail]]) => (
              <label className="flex items-start gap-3 text-sm" key={key}>
                <input
                  type="checkbox"
                  checked={modes[key]}
                  className="mt-1 size-4 shrink-0"
                  onChange={(e) =>
                    setModes({ ...modes, [key]: e.target.checked })
                  }
                />
                <span>
                  <strong className="block text-foreground">{label}</strong>
                  {detail}
                </span>
              </label>
            ))}
          </div>
          {modes.references && (
            <div className="grid gap-3 sm:grid-cols-2 text-sm font-semibold">
              <label className="grid gap-1.5 min-w-0">
                Source
                <Input
                  value={source}
                  maxLength={160}
                  placeholder="IITG course list"
                  onChange={(e) => setSource(e.target.value)}
                />
              </label>
              <label className="grid gap-1.5 min-w-0">
                Source date
                <Input
                  type="date"
                  value={asOf}
                  max={dayInIndia()}
                  onChange={(e) => setAsOf(e.target.value)}
                />
              </label>
            </div>
          )}
        </fieldset>
        {result ? (
          <>
            <ul className="space-y-2">
              {modes.references && (
                <li>Reference names saved · {result.references}</li>
              )}
              {modes.create && <li>Courses created · {result.created}</li>}
              {modes.rename && <li>Courses updated · {result.updated}</li>}
            </ul>
            {result.errors.length > 0 && (
              <Alert variant="warning">
                Check these rows before retrying. Completed changes stay saved.
                <ul>
                  {result.errors.map(({ row, code }) => (
                    <li key={row}>
                      Row {row} · {code}
                    </li>
                  ))}
                </ul>
              </Alert>
            )}
          </>
        ) : (
          plan && (
            <>
              <p className="text-sm">{file.name}</p>
              {modes.references && (
                <p className="text-sm">
                  Reference names across all semesters · {plan.referenceCount}
                </p>
              )}
              <Changes title="New reference names" rows={plan.additions} />
              <Changes title="New courses" rows={plan.missingCourses} />
              <Changes title="Missing course names" rows={plan.fills} />
              {plan.referenceConflicts.length + plan.nameConflicts.length >
              0 ? (
                <p className="text-sm">Select each name you want to replace.</p>
              ) : (
                !total && <p>No changes for the selected options.</p>
              )}
              <Changes
                title="Replace reference names"
                rows={plan.referenceConflicts}
                selected={references}
                onSelect={setReferences}
              />
              <Changes
                title="Rename existing courses"
                rows={plan.nameConflicts}
                selected={courses}
                onSelect={setCourses}
              />
            </>
          )
        )}
      </ModalBody>
      <ModalFooter>
        <Button
          variant="outline"
          disabled={busy}
          onClick={plan && !result ? edit : onClose}
        >
          {result ? "Close" : plan ? "Back" : "Cancel"}
        </Button>
        {!result && (
          <Button
            disabled={busy || !ready || (!!plan && !total)}
            onClick={submit}
          >
            {busy
              ? plan
                ? "Saving…"
                : "Checking…"
              : plan
                ? "Apply " + total + (total === 1 ? " change" : " changes")
                : "Preview changes"}
          </Button>
        )}
      </ModalFooter>
    </Modal>
  );
}
