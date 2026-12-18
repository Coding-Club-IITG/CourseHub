import { useState } from "react";
import { ActionDialog } from "../../../../components/ui/dialog";
import { addYear } from "../../../../api/year";
import { getCourse } from "../../../../api/course";
import { toast } from "../../../../feedback";

export function AddYearDialog({ course, courseCode, onAdded, onCancel }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(false);
  const [error, setError] = useState("");
  const currentYear = Number(
    new Intl.DateTimeFormat("en-IN", {
      year: "numeric",
      timeZone: "Asia/Kolkata",
    }).format(new Date()),
  );
  const years = Array.from({ length: 5 }, (_, i) =>
    String(currentYear - i),
  ).filter((year) => !course.some((item) => item.name === year));

  const save = async () => {
    setBusy(true);
    setError("");
    let saved = created;
    try {
      const { data } = await getCourse(courseCode);
      if (!data?.found) throw new Error();
      let latest = data;
      // A failed refresh or another representative may have added this year.
      if (!saved && !data.children?.some((year) => year.name === name)) {
        await addYear({ name, course: courseCode });
        saved = true;
        setCreated(true);
        latest = (await getCourse(courseCode)).data;
      }
      if (
        !latest?.found ||
        !latest.children?.some((year) => year.name === name)
      )
        throw new Error();
      onAdded(latest);
      if (saved) toast.success(`Year “${name}” added.`);
      else
        toast.info(
          `Year “${name}” already exists. The list has been refreshed.`,
        );
    } catch {
      setError(
        saved
          ? "Year added. Couldn’t refresh the list. Try again."
          : "Couldn’t add the year. Try again.",
      );
      setBusy(false);
    }
  };
  return (
    <ActionDialog
      context={courseCode}
      title="Add year"
      confirm={created ? "Refresh" : "Add year"}
      pending={created ? "Refreshing…" : "Adding…"}
      disabled={!name}
      busy={busy}
      error={error}
      onConfirm={save}
      onCancel={onCancel}
    >
      <label htmlFor="new-year">Year</label>
      <select
        id="new-year"
        value={name}
        disabled={busy || created || !years.length}
        onChange={(event) => {
          setError("");
          setName(event.target.value);
        }}
      >
        <option value="" disabled>
          {years.length ? "Select year" : "All available years have been added"}
        </option>
        {years.map((year) => (
          <option key={year} value={year}>
            {year}
          </option>
        ))}
      </select>
    </ActionDialog>
  );
}
