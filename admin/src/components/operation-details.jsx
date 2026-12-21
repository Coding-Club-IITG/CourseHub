import Loader from "../../../ui/loader";
import { useEffect, useState, useRef } from "react";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { ReviewPages } from "../../../ui/review-pages";
import { readOperations } from "@/apis/operations";

const date = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeZone: "Asia/Kolkata",
});
const clock = new Intl.DateTimeFormat("en-IN", {
  timeStyle: "medium",
  timeZone: "Asia/Kolkata",
});

export function When({ at, inline = false }) {
  const value = new Date(at);
  return (
    <time dateTime={at}>
      {date.format(value)}
      {inline ? (
        " · " + clock.format(value) + " IST"
      ) : (
        <small>
          {clock.format(value)}
          <span className="min-[901px]:hidden"> IST</span>
        </small>
      )}
    </time>
  );
}

export function Term({ id }) {
  const [year, session] = id.split("/");
  return (
    (session === "Jan-May" ? "January to May " : "July to November ") + year
  );
}
const labels = {
  previous: "Previous",
  current: "New",
  previousCode: "Previous code",
  currentCode: "New code",
  asOf: "Source date",
  br: "BR access",
  reserved: "Reserved code",
  expected: "Files submitted",
  references: "Reference titles",
  filled: "Missing titles filled",
  readOnly: "Shortcuts",
  courses: "Course lists",
  previousCourses: "Previous lists",
  previousCourses_courses: "Previous term lists",
  students: "Students",
  shared: "Shared folders",
  preserved: "Files kept",
  reassigned: "Reassigned",
  replaced: "Empty folders removed",
  entries: "Entries",
  parent: "Parent folder",
};

function label(key) {
  return (
    labels[key] ||
    key[0].toUpperCase() +
      key.slice(1).replace(/[A-Z]/g, (m) => " " + m.toLowerCase())
  );
}

function describe(value) {
  if (value === null || value === undefined || value === "") return "None";
  if (Array.isArray(value)) return value.join(", ");
  if (typeof value === "object")
    return Object.entries(value)
      .filter(([, v]) => v != null && v !== "")
      .map(([k, v]) => label(k) + " " + describe(v))
      .join(" · ");
  return String(value);
}

function Change({ row }) {
  const title = [
    row.roll,
    row.course,
    row.section && label(row.section),
    row.item,
  ]
    .filter(Boolean)
    .join(" · ");
  const before = row.before ?? row.previous,
    after = row.after ?? row.current;
  return (
    <li>
      <div>
        {title}
        {(before != null || after != null) && (
          <small>
            {describe(before)} → {describe(after)}
          </small>
        )}
        {row.access && <small>{row.access}</small>}
      </div>
      <Badge
        variant={
          row.change === "Dropped" || row.change === "Removed"
            ? "warning"
            : "success"
        }
      >
        {row.change}
      </Badge>
    </li>
  );
}

function Details({ data }) {
  const {
    action,
    affected,
    courses,
    counts = {},
    files,
    fields,
    rows,
    completed,
    cleaned,
    at,
    term,
  } = data;
  const renaming = action.endsWith("renamed");
  const values = [];
  if (affected)
    values.push([
      action.startsWith("File") ? "Uploaded by" : "Affected person",
      [affected.name, affected.roll].filter(Boolean).join(" · "),
    ]);

  if (term) values.push(["Semester", <Term id={term} />]);
  const ordered = ["previous", "current", "previousCode", "currentCode"];
  for (const key of new Set([...ordered, ...Object.keys(fields)])) {
    if (!Object.hasOwn(fields, key)) continue;
    const value = fields[key];
    const name =
      renaming && ["previous", "current"].includes(key)
        ? label(key) + " name"
        : label(key);
    values.push([name, describe(value)]);
  }
  if (courses?.length) values.push(["Affected courses", courses.join(", ")]);
  for (const [key, value] of Object.entries(counts)) {
    if (key !== "cleaned" && (value || key === "entries"))
      values.push([label(key), value]);
  }
  if (counts.removed)
    values.push([
      "Storage cleanup",
      counts.cleaned === counts.removed && cleaned ? (
        <When at={cleaned} inline />
      ) : (
        (counts.cleaned || 0) + " of " + counts.removed + " files removed"
      ),
    ]);
  if (completed && completed !== at)
    values.push(["Completed", <When at={completed} inline />]);
  if (!values.length) values.push(["Action", action]);
  return (
    <>
      <dl>
        {values.map(([title, value]) => (
          <div key={title}>
            <dt>{title}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {!!files?.length && (
        <ul>
          {files.map((file, i) => (
            <li key={i}>
              <div>
                {file.name}
                {file.feedback !== undefined && (
                  <small>
                    {file.feedback ? "Feedback provided" : "No feedback"}
                  </small>
                )}
                {file.role && (
                  <small>
                    {file.role} · <When at={file.at} inline />
                  </small>
                )}
              </div>
              <Badge
                variant={
                  ["Skipped", "Pending", "Rejected"].includes(file.result)
                    ? "warning"
                    : "success"
                }
              >
                {file.result}
              </Badge>
            </li>
          ))}
        </ul>
      )}
      {!!rows?.length && (
        <ul>
          {rows.map((row, i) => (
            <Change key={i} row={row} />
          ))}
        </ul>
      )}
    </>
  );
}

export default function OperationDetails({ id, filters }) {
  const [request, setRequest] = useState({});
  const [result, setResult] = useState({});
  const ref = useRef(null);
  useEffect(() => {
    const controller = new AbortController();
    readOperations(
      "detail",
      { id, filters, page: request.page },
      controller.signal,
    )
      .then((data) => {
        if (!controller.signal.aborted) setResult({ request, data });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setResult({ request, error });
      });
    return () => controller.abort();
  }, [id, filters, request]);
  const { data, error } = request === result.request ? result : {};
  function go(page) {
    ref.current.focus();
    ref.current.scrollIntoView({ block: "start" });
    setRequest({ page });
  }
  return (
    <section
      ref={ref}
      aria-label="Operation details"
      tabIndex={-1}
      className="operation-detail"
    >
      {error ? (
        <div role="alert">
          {error.message}{" "}
          <Button variant="outline" onClick={() => setRequest({ ...request })}>
            Retry
          </Button>
        </div>
      ) : data ? (
        <>
          <Details data={data} />
          {data.page != null && (
            <ReviewPages
              label="Changed entries"
              page={{
                number: data.page + 1,
                back: () => go(data.page - 1),
                forward: () => go(data.page + 1),
              }}
              next={data.more}
            />
          )}
        </>
      ) : (
        <Loader text="Loading changes…" />
      )}
    </section>
  );
}
