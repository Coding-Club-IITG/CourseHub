import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { timetable } from "@/apis/event";
import { toast } from "../feedback";

function Details({ data, title }) {
  if (!data) return null;
  return (
    <details className="rounded-lg border p-3 text-sm">
      <summary className="cursor-pointer font-bold">
        {title} · {data.courses.length} courses · {data.exams.length} exam times
      </summary>
      <div className="max-h-64 overflow-auto mt-3">
        <table className="w-full text-left">
          <thead>
            <tr>
              <th>Slot</th>
              <th>Type</th>
              <th>Date</th>
              <th>Time (IST)</th>
            </tr>
          </thead>
          <tbody>
            {data.exams.map((row) => (
              <tr key={row.slot + row.type}>
                <td>{row.slot}</td>
                <td>{row.type}</td>
                <td>{row.date}</td>
                <td>
                  {row.start}–{row.end}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 font-bold">Course slots</p>
        <ul className="grid grid-cols-2 md:grid-cols-3">
          {data.courses.map(([code, slot]) => (
            <li key={code}>
              {code} · {slot}
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}

function csvTemplates({ year, session }, dates) {
  const [mid, end] = [dates.midSem, dates.endSem].map(
    (v, i) =>
      v?.slice(5) ||
      (session === "Jan-May" ? ["02-20", "04-25"] : ["09-20", "11-25"])[i],
  );
  return {
    courses: ["course,slot", "CS101,A", "MA101,B"],
    exams: [
      "slot,type,date,start,end",
      `A,midSem,${year}-${mid},09:00,11:00`,
      `B,midSem,${year}-${mid},14:00,16:00`,
      `A,endSem,${year}-${end},09:00,12:00`,
      `B,endSem,${year}-${end},14:00,17:00`,
    ],
  };
}

export default function Timetable({ active, onPublished }) {
  const [scope] = useState({
    year: Number(active.currentYear),
    session: active.session,
    group: "shared",
  });
  const [status, setStatus] = useState(null),
    [preview, setPreview] = useState(null),
    [undo, setUndo] = useState(false);
  const [files, setFiles] = useState({}),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [trigger, retry] = useState(0);
  useEffect(() => {
    let live = true;
    timetable(scope, "read")
      .then((data) => {
        if (live) setStatus(data);
      })
      .catch(() => {
        if (live) setError("Couldn't load the timetable.");
      });
    return () => {
      live = false;
    };
  }, [scope, trigger]);
  async function submit(action) {
    setBusy(true);
    setError("");
    try {
      if (action === "revert") {
        setStatus(
          await timetable(scope, "revert", { version: status.version }),
        );
        setUndo(false);
        setPreview(null);
        onPublished();
        toast.success("Previous timetable restored.");
        return;
      }
      if (files.courses.size + files.exams.size > 100 * 1024)
        throw new Error("The two files must fit within 100 KiB combined.");
      const data = await timetable(scope, action, {
        courses: await files.courses.text(),
        exams: await files.exams.text(),
        revision: preview?.revision,
      });
      if (action === "preview") setPreview(data);
      else {
        setStatus(data);
        setPreview(null);
        onPublished();
        toast.success("Timetable published.");
      }
    } catch (e) {
      setPreview(null);
      setUndo(false);
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="mt-6 grid gap-4 rounded-xl border p-5">
      <div>
        <h2 className="font-bold text-xl">Exam timetable</h2>
        <p className="text-sm text-muted-foreground">
          Map simple courses to slots. Semester offerings and individual exam
          corrections take priority. Shared countdowns stay unchanged.
        </p>
      </div>
      {status?.current ? (
        <Details data={status.current} title="Published" />
      ) : status ? (
        <p>No timetable published for this selection.</p>
      ) : !error ? (
        <p role="status">Checking timetable…</p>
      ) : null}
      <div key={JSON.stringify(scope)} className="grid gap-4 sm:grid-cols-2">
        {Object.entries(csvTemplates(scope, active.dates)).map(
          ([key, rows]) => (
            <div key={key}>
              <label className="font-bold">
                {key === "courses" ? "Course slots CSV" : "Exam times CSV"}
                <Input
                  type="file"
                  accept=".csv"
                  disabled={busy}
                  onChange={(e) => {
                    setPreview(null);
                    setError("");
                    setUndo(false);
                    setFiles({ ...files, [key]: e.target.files[0] });
                  }}
                />
              </label>
              <a
                className="text-sm underline"
                href={
                  "data:text/csv;charset=utf-8," +
                  encodeURIComponent(rows.join("\r\n") + "\r\n")
                }
                download={key + ".csv"}
              >
                Download {key} template
              </a>
            </div>
          ),
        )}
      </div>
      {error && <Alert variant="destructive">{error}</Alert>}
      {preview && (
        <>
          <Details data={preview.preview} title="Preview" />
          {preview.warnings.map((text) => (
            <Alert key={text}>{text}</Alert>
          ))}
          {!!preview.missing.length && (
            <Alert>
              One exam type is missing for {preview.missing.join(", ")}.
            </Alert>
          )}
          {!!preview.changed.length && (
            <Alert>
              Removed or reassigned courses · {preview.changed.join(", ")}
            </Alert>
          )}
        </>
      )}
      {undo && (
        <Details data={status.previous} title="Restore this timetable" />
      )}
      <div className="flex flex-wrap gap-2">
        {!status && error && (
          <Button
            onClick={() => {
              setError("");
              retry(trigger + 1);
            }}
          >
            Retry
          </Button>
        )}
        {!undo && (
          <Button
            disabled={busy || !status || !files.courses || !files.exams}
            onClick={() => submit(preview ? "publish" : "preview")}
          >
            {preview ? "Publish timetable" : "Preview timetable"}
          </Button>
        )}
        {status?.previous && (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => {
              if (undo) submit("revert");
              else {
                setPreview(null);
                setUndo(true);
              }
            }}
          >
            {undo ? "Confirm restore" : "Restore previous"}
          </Button>
        )}
        {(preview || undo) && (
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => {
              setUndo(false);
              setPreview(null);
            }}
          >
            Cancel
          </Button>
        )}
      </div>
    </section>
  );
}
