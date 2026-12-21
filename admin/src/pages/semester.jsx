import Loader from "../../../ui/loader";
import { useContext, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FiCalendar, FiClock } from "react-icons/fi";
import CsvFile from "@/components/csv-file";
import { semester } from "@/apis/semester";
import { Checklist, SemesterHeading } from "@/components/reminders";
import { Reminders } from "@/apis/reminders";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { count } from "@/lib/utils";
import { toast } from "../feedback";
import { adjacentTerm, dayInIndia, termId } from "../../../ui/academic.mjs";

const modes = {
  settings: "Dates and rollover",
  calendar: "Calendar milestones",
  offerings: "Course offerings",
  slots: "Exam slots",
  events: "Exam exceptions",
  registrations: "Complete registrations",
  corrections: "Registration corrections",
  restore: "Restore previous semester revision",
};
const descriptions = {
  settings: "Leave an exam date blank to hide its countdown.",
  calendar: "Include all semester dates and deadlines.",
  offerings: "Enter the course code. All other fields are optional.",
  slots: "Enter a date, start time and end time for each slot.",
  events:
    "Include only exams that differ from the slot schedule. To remove all exceptions, upload just the template header and confirm the removals.",
  registrations: "Offering ID is optional. Upload all parts together.",
  corrections:
    "Include a reference for each course you add or drop. To drop a retired course, use the code on the original registration.",
  restore:
    "This restores the calendar, course offerings and exam times together.",
};

function CsvHelp({ kind, milestones }) {
  const tips = {
    calendar: (
      <>
        <p>
          Use <code>all</code> for exams that apply to everyone.
        </p>
        <p>Milestones · {milestones?.join(", ")}</p>
      </>
    ),
    offerings: (
      <>
        <p>
          A blank term uses the selected semester. Missing offering IDs are
          automatically filled in.
        </p>
        <p>
          For duration, use <code>full</code> for both exams, <code>pre</code>{" "}
          for mid-sem only or <code>post</code> for end-sem only. Leave it blank
          if unsure.
        </p>
      </>
    ),
    events: (
      <>
        <p>
          For <code>scheduled</code>, enter a slot or the date and both times.
        </p>
        <p>
          For <code>none</code> or <code>unknown</code>, leave the slot, date
          and times blank.
        </p>
      </>
    ),
  };
  if (!tips[kind]) return null;
  return (
    <details className="text-sm">
      <summary className="cursor-pointer font-semibold">
        CSV field guide
      </summary>
      <div className="mt-2 grid gap-2 text-muted-foreground">{tips[kind]}</div>
    </details>
  );
}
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

function examplesFor(kind, term) {
  const [year, session] = term.split("/");
  const [registration, mid, end] = (
    session === "Jan-May"
      ? ["01-04", "02-25", "05-02"]
      : ["07-25", "09-20", "11-20"]
  ).map((day) => year + "-" + day);
  const examples = {
    calendar: [
      `${term},all,registration,${registration},${registration}`,
      `${term},all,midSem,${mid},${mid}`,
      `${term},all,endSem,${end},${end}`,
    ],
    offerings: [`${term},cs101-a,CS101,,,,,A,full,A`, ",,MA102,,,,,,,"],
    slots: [`A,midSem,${mid},09:00,11:00`, `A,endSem,${end},09:00,12:00`],
    events: ["cs101-a,midSem,scheduled,A,,,", "cs101-a,endSem,none,,,,"],
    registrations: [
      `${term},999000001,CS101,cs101-a`,
      `${term},999000002,MA102,`,
    ],
    corrections: [
      `${term},999000001,MA102,add,EXAMPLE-01`,
      `${term},999000002,MA102,drop,EXAMPLE-02`,
    ],
  };
  return examples[kind];
}

const columnLabels = {
  offeringId: "Offering ID",
  previous: "Previous offering",
  current: "New offering",
  midSem: "Mid-sem exam",
  endSem: "End-sem exam",
};

function ReviewRows({ rows, title }) {
  const [page, setPage] = useState(0);
  if (!rows?.length) return null;
  const keys =
      "action" in rows[0]
        ? [
            "roll",
            "course",
            "action",
            "previous",
            "current",
            "midSem",
            "endSem",
            "access",
          ].filter((key) => rows.some((row) => key in row))
        : "examSlot" in rows[0]
          ? [
              "code",
              "examSlot",
              "duration",
              "section",
              "offeringId",
              "programme",
              "semester",
              "department",
              "specialization",
            ]
          : Object.keys(rows[0]),
    start = page * 30;
  return (
    <details
      className="min-w-0 rounded-lg border p-3 text-sm"
      open={rows.length <= 8}
    >
      <summary className="cursor-pointer font-bold">
        {title} · {rows.length}
      </summary>
      <div className="overflow-auto max-h-72 mt-3">
        <table className="w-full text-left whitespace-nowrap">
          <thead>
            <tr>
              {keys.map((k) => (
                <th key={k} className="pr-4 pb-2">
                  {columnLabels[k] ?? label(k)}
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
    source: ["settings", "restore"].includes(kind) ? "Admin review" : "",
    asOf: dayInIndia(),
    cutoff: data.cutoff,
    midSem: data.dates.midSem || "",
    endSem: data.dates.endSem || "",
  });
  const [files, setFiles] = useState([]),
    [preview, setPreview] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [clear, setClear] = useState(false);
  const [drops, setDrops] = useState(false);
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
        confirmDrops: drops,
        confirmClear: clear,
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
      setDrops(false);
      setClear(false);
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
              Leave the rollover date blank to use{" "}
              {dateLabel(data.defaultCutoff)} at midnight IST.
            </p>
          </>
        )}
        {header && (
          <>
            <CsvFile
              name={kind}
              header={header}
              examples={examplesFor(kind, term)}
              multiple={full}
              onChange={setFiles}
            />
            <CsvHelp kind={kind} milestones={data.milestones} />
          </>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          {control("source", "Source or notice reference", "text", {
            maxLength: 160,
            placeholder: "E.g. Academic Affairs circular",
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
              I checked the semester and both totals. The list includes all
              students and all changes due by the source date.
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
          {preview.entries != null && (
            <p>
              {count(preview.count, "student")} ·{" "}
              {count(preview.entries, "source row")} ·{" "}
              {count(preview.drops, "removal")} ·{" "}
              {count(preview.reassigned, "reassignment")}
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
          {kind === "restore" && (
            <p>
              Restore {preview.changes.offerings?.length ?? 0} offerings and{" "}
              {preview.changes.exams?.length ?? 0} exam times.
            </p>
          )}
          {preview.clearEvents && (
            <label className="flex gap-2 text-sm font-bold">
              <input
                type="checkbox"
                checked={clear}
                onChange={(e) => setClear(e.target.checked)}
              />
              {preview.previousCount === 1
                ? "Remove the only published exam exception"
                : `Remove all ${preview.previousCount} published exam exceptions`}{" "}
              for {term}.
            </label>
          )}
          {!!preview.drops && (
            <label className="flex gap-2 text-sm font-bold">
              <input
                type="checkbox"
                checked={drops}
                onChange={(e) => setDrops(e.target.checked)}
              />
              {preview.drops === 1
                ? "I reviewed the removal and its effect on access."
                : `I reviewed all ${preview.drops} removals and their effect on access.`}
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
              setDrops(false);
              setClear(false);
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
            (preview?.clearEvents && !clear) ||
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

function Workspace({ data, reload, initialKind }) {
  const [kind, setKind] = useState(initialKind);
  const { coverage, edition, calendar, meta } = data;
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
          <h2 className="font-bold text-xl">
            <label htmlFor="semester-action">Select an action</label>
          </h2>
          <select
            className={select}
            id="semester-action"
            value={kind}
            onChange={(e) => setKind(e.target.value)}
          >
            {Object.entries(modes)
              .filter(([key]) => !(key === "restore" && !data.previous))
              .map(([key, v]) => (
                <option key={key} value={key}>
                  {v}
                </option>
              ))}
          </select>
          <Editor key={kind} data={data} kind={kind} reload={reload} />
        </section>
        <aside className={panel + " text-sm"}>
          <h2 className="font-bold text-lg">Import status</h2>
          {edition?.source?.asOf && edition.source.asOf !== last && (
            <p>Latest correction · {dateLabel(edition.source.asOf)}</p>
          )}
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
          <div className="border-t pt-4 grid gap-2">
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
      <div className="mt-4 grid grid-cols-1 gap-3">
        <ReviewRows
          rows={data.legacyGroups}
          title="Earlier timetables by group"
        />
        <ReviewRows rows={data.offerings} title="Published course offerings" />
        <ReviewRows rows={data.exams} title="Published exam slots" />
        <ReviewRows rows={data.events} title="Published exam exceptions" />
        <ReviewRows
          rows={data.mappings}
          title="Earlier mappings for courses without offerings"
        />
        <ReviewRows rows={calendar} title="Calendar milestones" />
      </div>
    </>
  );
}
function Editors({ term, kind }) {
  const { refresh } = useContext(Reminders);
  const [data, setData] = useState(null),
    [attempt, setAttempt] = useState(0),
    [error, setError] = useState("");
  const reload = () => {
    setData(null);
    setError("");
    setAttempt((n) => n + 1);
    refresh();
  };
  useEffect(() => {
    let live = true;
    semester({ term })
      .then((value) => {
        if (live) setData(value);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [term, attempt]);
  if (error)
    return (
      <Alert variant="destructive">
        {error}{" "}
        <Button onClick={reload} variant="outline">
          Retry
        </Button>
      </Alert>
    );
  return data ? (
    <Workspace data={data} reload={reload} initialKind={kind} />
  ) : (
    <Loader text="Loading semester…" />
  );
}

const tabs = {
  reminders: "Reminders",
  imports: "Configuration",
};
export default function Semester() {
  const { data, error, refresh } = useContext(Reminders);
  const [params, setParams] = useSearchParams();
  const view = params.get("view");
  const tab = Object.hasOwn(tabs, view) ? view : "reminders";
  const selected = params.get("editor");
  const kind =
    Object.hasOwn(modes, selected) && selected !== "restore"
      ? selected
      : "settings";
  const term = data?.term;
  function navigate(term, view, editor) {
    setParams({ term, view, ...(editor && { editor }) });
  }
  function edit(destination) {
    if (destination === "next") {
      navigate(adjacentTerm(term), "imports", "calendar");
    } else navigate(term, "imports", destination);
  }
  return (
    <div className="admin-page">
      <div className="max-w-[1100px]">
        {error && (
          <Alert variant="destructive">
            {error}{" "}
            <Button onClick={refresh} variant="outline">
              Retry
            </Button>
            {!data && (
              <Button variant="ghost" onClick={() => setParams({})}>
                Current semester
              </Button>
            )}
          </Alert>
        )}
        {data ? (
          <>
            <SemesterHeading term={term} onTerm={(id) => navigate(id, tab)} />
            <div className="semester-tabs">
              {Object.entries(tabs).map(([key, label]) => (
                <button
                  type="button"
                  key={key}
                  aria-pressed={tab === key}
                  onClick={() => {
                    if (tab !== key) navigate(term, key);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            {tab === "reminders" ? (
              <Checklist
                key={term}
                edit={edit}
                onTerm={(id) => navigate(id, tab)}
              />
            ) : (
              <Editors key={term + tab + kind} term={term} kind={kind} />
            )}
          </>
        ) : (
          !error && <Loader text="Loading semester…" />
        )}
      </div>
    </div>
  );
}
