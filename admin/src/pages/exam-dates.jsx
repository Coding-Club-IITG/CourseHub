import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FiCalendar, FiCheckCircle, FiClock, FiDownload } from "react-icons/fi";
import { semester } from "@/apis/event";
import { PageHeading } from "@/components/ui/page";
import Timetable from "@/components/timetable";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { toast } from "../feedback";
import { dayInIndia, termId, sessions } from "../../../ui/academic.mjs";

const modes = {
  settings: "Dates and rollover",
  calendar: "Calendar milestones",
  offerings: "Course offerings",
  slots: "Exam slots",
  events: "Exam exceptions",
  registrations: "Complete registrations",
  corrections: "Registration corrections",
  titles: "Reference titles · all terms",
  seed: "Initialize reference catalogue",
  restore: "Restore previous semester revision",
};
const descriptions = {
  settings:
    "One countdown per exam period for everyone. Leave an exam date empty to hide it.",
  calendar:
    "Include registration and drop deadlines. Use all as the scope for common exam periods.",
  offerings:
    "Review different programmes, sections and half-semester courses before replacing the list.",
  slots:
    "Replace all slot times. Use the two-file timetable below to change simple course mappings too.",
  events:
    "Replace the exception list. Use scheduled, none or unknown for each offering and window.",
  registrations:
    "Use a complete verified export. Select all parts together. Check totals against the issuing office.",
  corrections:
    "Use add or drop with a source reference. An explicit final drop can leave a student with no courses.",
  titles:
    "Fill missing reference names and review replacements individually. Use Courses to rename live courses.",
  seed: "Copy the bundled catalogue once. Keep the current CE698 name pending review. This creates no folders.",
  restore:
    "Restore the previous calendar, offerings and exam times together. Registrations and names are separate.",
};
const field = "grid gap-1.5 text-sm font-semibold min-w-0";
const select =
  "min-h-11 w-full rounded-md border bg-background px-3 text-sm font-medium";
const panel = "rounded-xl border p-4 sm:p-5 grid gap-4 min-w-0";
const label = (s) =>
  s.replace(/([A-Z])/g, " $1").replace(/^./, (v) => v.toUpperCase());
const dateLabel = (d) =>
  d
    ? new Date(d + "T00:00:00Z").toLocaleDateString("en-IN", {
        timeZone: "UTC",
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "Pending";

function ReviewRows({ rows, title }) {
  const [page, setPage] = useState(0);
  if (!rows?.length) return null;
  const keys = Object.keys(rows[0]),
    start = page * 30;
  return (
    <details className="rounded-lg border p-3 text-sm" open={rows.length <= 8}>
      <summary className="cursor-pointer font-bold">
        {title} · {rows.length}
      </summary>
      <div className="overflow-auto max-h-72 mt-3">
        <table className="w-full text-left whitespace-nowrap">
          <thead>
            <tr>
              {keys.map((k) => (
                <th key={k} className="pr-4 pb-2">
                  {label(k)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(start, start + 30).map((r, i) => (
              <tr key={i} className="border-t">
                {keys.map((k) => (
                  <td key={k} className="pr-4 py-2">
                    {r[k] || "—"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > 30 && (
        <div className="flex items-center gap-3 mt-3">
          <Button
            size="sm"
            variant="outline"
            disabled={!page}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </Button>
          {start + 1}–{Math.min(start + 30, rows.length)}
          <Button
            size="sm"
            variant="outline"
            disabled={start + 30 >= rows.length}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </details>
  );
}

function Editor({ data, kind, reload }) {
  const { term, columns } = data;
  const [input, setInput] = useState({
    source: ["settings", "seed", "restore"].includes(kind)
      ? "Admin review"
      : "",
    asOf: dayInIndia(),
    cutoff: data.cutoff,
    midSem: data.dates.midSem || "",
    endSem: data.dates.endSem || "",
  });
  const [files, setFiles] = useState([]),
    [preview, setPreview] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [approved, setApproved] = useState([]),
    [drops, setDrops] = useState(false);
  const full = kind === "registrations",
    header = columns[kind];
  function update(key, value) {
    setInput({ ...input, [key]: value });
  }
  const control = (key, title, type = "text", extra = {}) => (
    <label className={field}>
      {title}
      <Input
        type={type}
        value={input[key] ?? ""}
        onChange={(e) => update(key, e.target.value)}
        {...extra}
      />
    </label>
  );
  async function submit() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      let parts = preview?.parts;
      if (full && files.length > 1 && !parts) {
        parts = [];
        for (const file of files)
          parts.push((await semester({ file, term, kind, part: true })).id);
      }
      const options = {
        ...input,
        revision: preview?.revision,
        approved,
        confirmDrops: drops,
        parts,
      };
      const result = await semester({
        term,
        kind,
        options,
        file: parts ? null : files[0],
      });
      if (!preview) {
        setPreview({ ...result, parts });
        return;
      }
      toast.success(
        result.unchanged ? "Already up to date" : "Changes published",
      );
      reload();
    } catch (e) {
      setError(e.message);
      setPreview(null);
      setApproved([]);
      setDrops(false);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <p className="text-sm text-muted-foreground">{descriptions[kind]}</p>
      <fieldset disabled={busy || !!preview} className="grid gap-4 min-w-0">
        {kind === "settings" && (
          <>
            <div className="grid sm:grid-cols-3 gap-3">
              {control("cutoff", "Rollover override", "date", {
                disabled: term <= termId(data.active),
              })}
              {control("midSem", "Mid-sem starts", "date")}
              {control("endSem", "End-sem starts", "date")}
            </div>
            <p className="text-muted-foreground text-sm">
              Default rollover · {dateLabel(data.defaultCutoff)} at midnight
              IST. Clear a future override to use the default.
            </p>
          </>
        )}
        {header && (
          <>
            <div className="flex flex-wrap items-end gap-3">
              <label className={field + " grow"}>
                {full ? "Registration CSV files" : "CSV file"}
                <Input
                  type="file"
                  accept=".csv"
                  multiple={full}
                  onChange={(e) => setFiles(Array.from(e.target.files))}
                />
              </label>
              <Button asChild variant="outline">
                <a
                  download={kind + ".csv"}
                  href={
                    "data:text/csv;charset=utf-8," +
                    encodeURIComponent(header + "\r\n")
                  }
                >
                  <FiDownload />
                  Template
                </a>
              </Button>
            </div>
            {kind === "calendar" && (
              <p className="text-sm break-words">
                Milestones · {data.milestones.join(", ")}
              </p>
            )}
          </>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          {control("source", "Source or notice reference", "text", {
            maxLength: 160,
            placeholder: "e.g. Academic Affairs circular",
          })}
          {control("asOf", "Source date", "date", { max: dayInIndia() })}
        </div>
        {full && (
          <>
            <div className="grid sm:grid-cols-2 gap-3">
              {control("rolls", "Expected students", "number", { min: 1 })}
              {control("entries", "Expected registrations", "number", {
                min: 1,
              })}
            </div>
            <label className="flex gap-2 text-sm">
              <input
                type="checkbox"
                checked={!!input.complete}
                onChange={(e) => update("complete", e.target.checked)}
              />
              I verified the term, full population and control totals.
            </label>
          </>
        )}
      </fieldset>
      {preview && (
        <div className="grid gap-3 min-w-0">
          <h3 className="font-bold">Review changes · {term}</h3>
          {preview.warnings?.map((s) => (
            <Alert key={s} variant="warning">
              {s}
            </Alert>
          ))}
          {preview.seed > 0 && (
            <p>Initialize {preview.seed} reference names.</p>
          )}
          {preview.additions && (
            <p>{preview.additions.length} missing names to fill</p>
          )}
          {!!preview.conflicts?.length && (
            <div className="grid gap-2 max-h-60 overflow-auto">
              <p className="text-sm font-semibold">
                Select each replacement to approve it.
              </p>
              {preview.conflicts.map((r) => (
                <label key={r.code} className="flex items-start gap-2 text-sm">
                  <input
                    className="mt-1"
                    type="checkbox"
                    checked={approved.includes(r.code)}
                    onChange={(e) =>
                      setApproved(
                        e.target.checked
                          ? [...approved, r.code]
                          : approved.filter((c) => c !== r.code),
                      )
                    }
                  />
                  {r.code} · {r.previous} → {r.name}
                </label>
              ))}
            </div>
          )}
          {preview.entries != null && (
            <p>
              {preview.count} students · {preview.entries} source rows ·{" "}
              {preview.drops} removals
            </p>
          )}
          <ReviewRows
            rows={
              Array.isArray(preview.changes) ? preview.changes : preview.details
            }
            title={
              kind === "offerings" ? "Unknown duration or slot" : "Changes"
            }
          />
          {kind === "offerings" && (
            <ReviewRows
              rows={preview.changes.offerings}
              title="All offerings"
            />
          )}
          {kind === "titles" && !!preview.additions?.length && (
            <ReviewRows
              title="Missing reference names"
              rows={preview.additions.map((code) => ({ code }))}
            />
          )}
          {kind === "restore" && (
            <p>
              Restore {preview.changes.offerings?.length ?? 0} offerings and{" "}
              {preview.changes.exams?.length ?? 0} exam times.
            </p>
          )}
          {!!preview.drops && (
            <label className="flex gap-2 text-sm font-bold">
              <input
                type="checkbox"
                checked={drops}
                onChange={(e) => setDrops(e.target.checked)}
              />
              I reviewed all {preview.drops} removals and their effect on
              access.
            </label>
          )}
        </div>
      )}
      {error && <Alert variant="destructive">{error}</Alert>}
      <div className="flex justify-end gap-3">
        {preview && (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => {
              setPreview(null);
              setApproved([]);
              setDrops(false);
            }}
          >
            Edit
          </Button>
        )}
        <Button
          disabled={
            busy ||
            !input.source.trim() ||
            (!!header && !files.length) ||
            (!!preview?.drops && !drops)
          }
          onClick={submit}
        >
          {busy ? "Working…" : preview ? "Publish changes" : "Preview changes"}
        </Button>
      </div>
    </>
  );
}

function Workspace({ data, reload }) {
  const [kind, setKind] = useState("settings");
  const [year, session] = data.term.split("/"),
    today = dayInIndia();
  const { coverage, edition, calendar, meta } = data;
  const pending = calendar.filter(
    (m) =>
      !["break", "instruction", "midSem", "endSem"].includes(m.milestone) &&
      m.endDate <= today &&
      (!edition?.source?.lastFull || m.endDate > edition.source.lastFull),
  );
  const last = edition?.source?.lastFull;
  const status = [
    ["Calendar", data.cutoff || data.defaultCutoff, "Semester rollover"],
    ["Mid-sem", data.dates.midSem, "First exam day"],
    ["End-sem", data.dates.endSem, "First exam day"],
    ["Registrations", last, "Last verified export"],
  ];
  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {status.map(([title, day, caption]) => (
          <section key={title} className="rounded-xl border p-4">
            <div className="flex items-center gap-2 text-muted-foreground text-sm">
              {day ? <FiCalendar /> : <FiClock />}
              {title}
            </div>
            <p className="font-bold text-lg mt-2">{dateLabel(day)}</p>
            <p className="text-xs text-muted-foreground">{caption}</p>
          </section>
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px] mt-5 items-start">
        <section className={panel}>
          <h2 className="font-bold text-xl">Manage semester</h2>
          <select
            className={select}
            aria-label="Action"
            value={kind}
            onChange={(e) => setKind(e.target.value)}
          >
            {Object.entries(modes)
              .filter(
                ([key]) =>
                  !(key === "seed" && data.catalogue) &&
                  !(key === "restore" && !data.previous),
              )
              .map(([key, v]) => (
                <option key={key} value={key}>
                  {v}
                </option>
              ))}
          </select>
          <Editor key={kind} data={data} kind={kind} reload={reload} />
        </section>
        <aside className={panel + " text-sm"}>
          <h2 className="font-bold text-lg">Pending checks</h2>
          {!data.catalogue && <p>Initialize the reference catalogue.</p>}
          {!calendar.length && <p>Review registration and drop deadlines.</p>}
          {!last && <p>Verify the registration snapshot.</p>}
          {edition?.source?.asOf && edition.source.asOf !== last && (
            <p>Latest correction · {dateLabel(edition.source.asOf)}</p>
          )}
          {pending.map((m, i) => (
            <p key={i}>
              {label(m.milestone)} · {dateLabel(m.endDate)}
            </p>
          ))}
          {coverage.unknown > 0 && (
            <p>{coverage.unknown} offerings need a duration or slot check.</p>
          )}
          {data.legacyDates && (
            <details>
              <summary className="cursor-pointer">
                Earlier dates without a term
              </summary>
              <p className="mt-2">
                Confirm the semester before reusing these dates.
              </p>
              {Object.entries(data.legacyDates).map(([group, d]) => (
                <p key={group}>
                  {group === "first" ? "Semesters 1–2" : "Others"} ·{" "}
                  {d.midSem || "—"} / {d.endSem || "—"}
                </p>
              ))}
            </details>
          )}
          {data.legacy > 0 && (
            <p>
              Review {data.legacy} earlier group timetables before switching.
            </p>
          )}
          {!!data.catalogue &&
            !!calendar.length &&
            !!last &&
            !pending.length &&
            !coverage.unknown &&
            !data.legacy &&
            !data.legacyDates && (
              <p className="flex gap-2 items-center">
                <FiCheckCircle />
                No pending checks
              </p>
            )}
          <div className="border-t pt-4 grid gap-2">
            <h3 className="font-bold">Import status</h3>
            {Object.entries({
              offerings: coverage.offerings,
              slots: coverage.slots,
              exceptions: coverage.events,
            }).map(([k, n]) => (
              <div key={k} className="flex justify-between">
                {label(k)}
                <strong>{n}</strong>
              </div>
            ))}
            {Object.entries(meta).map(([k, v]) => (
              <p key={k} className="text-xs text-muted-foreground">
                {label(k)} · {dateLabel(dayInIndia(new Date(v.at)))}
              </p>
            ))}
          </div>
          <div className="flex gap-4 font-bold">
            <Link to="/admin/courses">Courses</Link>
            <Link to="/admin/students">Students & BRs</Link>
          </div>
        </aside>
      </div>
      <div className="mt-4 grid gap-3">
        <ReviewRows
          rows={data.legacyGroups}
          title="Earlier timetables by group"
        />
        <ReviewRows rows={calendar} title="Calendar milestones" />
      </div>
      <Timetable
        active={{ currentYear: year, session, dates: data.dates }}
        onPublished={reload}
      />
    </>
  );
}
export default function Semester() {
  const [term, setTerm] = useState(""),
    [data, setData] = useState(null),
    [attempt, setAttempt] = useState(0),
    [error, setError] = useState("");
  const reload = () => {
    setData(null);
    setAttempt((n) => n + 1);
  };
  useEffect(() => {
    let live = true;
    semester({ term })
      .then((value) => {
        if (live) {
          setData(value);
          setError("");
        }
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [term, attempt]);
  const [year, session] = (term || data?.term || "/").split("/");
  const years = data
    ? Array.from(
        { length: Number(data.active.currentYear) - 1998 },
        (_, i) => Number(data.active.currentYear) + 1 - i,
      )
    : [];
  return (
    <div className="admin-page">
      <div className="max-w-[1100px]">
        <PageHeading
          title="Semester"
          description="Manage academic dates and verified imports. Times are in IST."
        >
          {data && (
            <div className="grid grid-cols-[100px_134px] gap-2">
              <select
                aria-label="Year"
                className={select}
                value={year}
                onChange={(e) => setTerm(e.target.value + "/" + session)}
              >
                {years.map((y) => (
                  <option key={y}>{y}</option>
                ))}
              </select>
              <select
                aria-label="Term"
                className={select}
                value={session}
                onChange={(e) => setTerm(year + "/" + e.target.value)}
              >
                {sessions.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>
          )}
        </PageHeading>
        {error ? (
          <Alert variant="destructive">
            {error}{" "}
            <Button onClick={reload} variant="outline">
              Retry
            </Button>
          </Alert>
        ) : data && (!term || term === data.term) ? (
          <Workspace key={data.term + attempt} data={data} reload={reload} />
        ) : (
          <p role="status">Loading semester…</p>
        )}
      </div>
    </div>
  );
}
