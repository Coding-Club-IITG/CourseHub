import { useContext, useState, useRef, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  FiCalendar,
  FiCheck,
  FiCheckCircle,
  FiChevronRight,
  FiClock,
  FiFolder,
  FiRefreshCw,
  FiUsers,
  FiAlertCircle,
  FiArrowUpRight,
} from "react-icons/fi";
import { Reminders, changeReminder } from "@/apis/reminders";
import { Button } from "./ui/button";
import { Modal, ModalHeader, ModalBody, ModalFooter } from "./ui/modal";
import { Alert } from "./ui/alert";
import { Input } from "./ui/input";
import { toast } from "../feedback";
import { sessions, timeZone } from "../../../ui/academic.mjs";
import "./reminders.css";

const labels = {
  overdue: "Overdue",
  today: "Due today",
  upcoming: "Upcoming",
  snoozed: "Snoozed",
  done: "Done",
};
const filters = {
  Open: ["overdue", "today", "upcoming"],
  Snoozed: ["snoozed"],
  Done: ["done"],
};
const termLabel = (term) => term.split("/").reverse().join(" ");
const date = (day, long = false) =>
  new Date(day + "T00:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(long && { year: "numeric" }),
    timeZone: "UTC",
  });
const editorIcons = {
  students: FiUsers,
  courses: FiFolder,
  registrations: FiRefreshCw,
};
const destinations = {
  students: "View BRs",
  courses: "View courses",
  registrations: "Review import",
  slots: "Exam slots",
  events: "Exam exceptions",
  next: "Next semester",
};

export function SemesterHeading({ term, onTerm }) {
  const { data } = useContext(Reminders);
  const upper = Math.min(
    2099,
    Math.max(Number(data.current.slice(0, 4)) + 1, Number(term.slice(0, 4))),
  );
  const years = Array.from({ length: upper - 1999 }, (_, i) => upper - i);
  return (
    <div className="semester-heading">
      <h1 className="text-[28px] sm:text-[32px] font-bold tracking-tight">
        Semester
      </h1>
      <label className="flex items-center gap-1 border rounded-md px-2 bg-background justify-self-end">
        <FiCalendar aria-hidden="true" className="max-[360px]:hidden" />
        <select
          aria-label="Semester"
          className="min-h-11 text-sm bg-background"
          value={term}
          onChange={(e) => onTerm(e.target.value)}
        >
          {years.flatMap((y) =>
            sessions.map((s) => (
              <option value={y + "/" + s} key={y + s}>
                {s} {y}
              </option>
            )),
          )}
        </select>
      </label>
    </div>
  );
}

function Readiness({ tasks, open }) {
  const ref = useRef(null);
  useEffect(() => {
    const screen = window.matchMedia("(min-width: 1001px)");
    const sync = () => {
      ref.current.open = screen.matches;
    };
    sync();
    screen.addEventListener("change", sync);
    return () => screen.removeEventListener("change", sync);
  }, []);
  const ready = tasks.filter((t) => t.ready);
  const done = ready.filter((t) => t.status === "done").length;
  return (
    <details className="semester-ready" ref={ref}>
      <summary>
        <span>Semester readiness</span>
        <b>
          {done} / {ready.length}
        </b>
        <progress
          aria-label="Semester readiness"
          value={done}
          max={ready.length}
        />
      </summary>
      <div>
        {ready.map((t) => (
          <button type="button" key={t.id} onClick={() => open(t)}>
            {t.status === "done" ? (
              <FiCheckCircle className="text-success" aria-label="Done" />
            ) : (
              <span className="size-3.5 border border-input rounded-full" />
            )}
            {t.title}
          </button>
        ))}
      </div>
    </details>
  );
}

function TaskGroup({ status, tasks, open }) {
  const rows = tasks.filter((t) => t.status === status);
  if (!rows.length) return null;
  return (
    <section className={"task-group " + status}>
      <h2>
        {status === "overdue" && <FiAlertCircle />}
        {labels[status]}
        <span>{rows.length}</span>
      </h2>
      <div className="rounded-xl border bg-background divide-y">
        {rows.map((t) => {
          const Icon =
            t.status === "done"
              ? FiCheck
              : t.until
                ? FiClock
                : editorIcons[t.editor] || FiCalendar;
          return (
            <button
              type="button"
              key={t.id}
              className="task-row"
              onClick={() => open(t)}
            >
              <span className="task-icon">
                <Icon aria-hidden="true" />
              </span>
              <span className="grow">
                <b>{t.title}</b>
                <span className="block mt-1 text-sm text-muted-foreground">
                  {t.until
                    ? "Snoozed by " + t.by + " · Due " + date(t.date, true)
                    : t.status === "done" && t.by
                      ? "Completed by " + t.by
                      : t.detail}
                </span>
              </span>
              <time dateTime={t.until || t.date}>
                {t.until ? "Until " : ""}
                {date(t.until || t.date)}
              </time>
              <FiChevronRight aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </section>
  );
}

function TaskDialog({ task, close, edit, changed }) {
  const { data, refresh } = useContext(Reminders);
  const [snooze, setSnooze] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const tomorrow = new Date(Date.parse(data.today) + 86400000)
    .toISOString()
    .slice(0, 10);
  const [until, setUntil] = useState(tomorrow);
  const done = task.status === "done",
    roster = !task.manual && task.editor === "registrations";
  const destination = destinations[task.editor] || "Open editor";
  async function save(action) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await changeReminder(
        task,
        action,
        action === "snooze" ? until : undefined,
      );
      changed(action);
      toast.success("Shared checklist updated", { toastId: "semester-update" });
    } catch (e) {
      setError(e.message);
      setBusy(false);
    } finally {
      refresh();
    }
  }
  const title = snooze ? "Snooze for everyone" : task.title;
  return (
    <Modal label={title} busy={busy} onClose={close}>
      <ModalHeader>{title}</ModalHeader>
      <ModalBody className="grid gap-3">
        <p className="font-bold text-foreground">
          {labels[task.status]} · {date(task.date, true)} ·{" "}
          {termLabel(task.term)}
        </p>
        {snooze ? (
          <>
            <label className="grid gap-2">
              {task.title}
              <span>Remind us on</span>
              <Input
                type="date"
                min={tomorrow}
                required
                value={until}
                onChange={(e) => setUntil(e.target.value)}
              />
            </label>
            <p>The deadline stays the same.</p>
          </>
        ) : (
          <>
            <p>{task.detail}</p>
            {task.id === "br" && (
              <p>
                Compare active BRs with the approved roster. Add incoming BRs
                and revoke outgoing BRs individually.
              </p>
            )}
            {task.id === "folders" && (
              <p>
                Look for an existing year before adding one. Agree on ownership
                before linking shared material.
              </p>
            )}
            {task.until && (
              <p>
                Snoozed by {task.by} until {date(task.until, true)}.
              </p>
            )}
            {done && task.by && (
              <p>
                Completed by {task.by} ·{" "}
                {new Date(task.at).toLocaleString("en-IN", {
                  timeZone,
                })}{" "}
                IST
              </p>
            )}
            {task.blocked && (
              <p>Verify the full roster before signing off on folders.</p>
            )}
            {roster && (
              <p>
                Only a verified full export dated {date(task.date, true)} or
                later closes this check.{" "}
                {task.verified &&
                  "Last full export · " + date(task.verified, true)}
              </p>
            )}
            {task.manual && !done && (
              <p className="text-sm">
                Completing this check updates it for all admins.
              </p>
            )}
          </>
        )}
        {error && <Alert variant="destructive">{error}</Alert>}
      </ModalBody>
      <ModalFooter className="flex-wrap">
        {snooze ? (
          <>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => setSnooze(false)}
            >
              Cancel
            </Button>
            <Button
              disabled={busy || !until || until < tomorrow}
              onClick={() => save("snooze")}
            >
              Snooze reminder
            </Button>
          </>
        ) : (
          <>
            {!done && (
              <Button
                disabled={busy}
                variant="outline"
                onClick={() => (task.until ? save("resume") : setSnooze(true))}
              >
                <FiClock />
                {task.until ? "Resume" : "Snooze"}
              </Button>
            )}
            {["students", "courses"].includes(task.editor) ? (
              <Button asChild variant="outline">
                <Link to={"/admin/" + task.editor}>
                  <FiArrowUpRight />
                  {destination}
                </Link>
              </Button>
            ) : (
              <Button
                disabled={busy}
                variant={task.manual ? "outline" : "default"}
                onClick={() => edit(task.editor)}
              >
                {destination}
              </Button>
            )}
            {task.manual && !task.blocked && (
              <Button
                disabled={busy}
                onClick={() => save(done ? "reopen" : "complete")}
              >
                {!done && <FiCheck />}
                {done ? "Reopen" : "Mark done"}
              </Button>
            )}
          </>
        )}
      </ModalFooter>
    </Modal>
  );
}

export function Checklist({ edit, onTerm }) {
  const { data } = useContext(Reminders);
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState("Open");
  const { tasks, term, counts } = data;
  const id = params.get("task"),
    task = tasks.find((t) => t.id === id);
  const open = (t) => setParams({ term, task: t.id }, { replace: true });
  const close = () => setParams({ term }, { replace: true });
  const totals = Object.entries(filters).map(([name, states]) => [
    name,
    tasks.filter((t) => states.includes(t.status)).length,
  ]);
  return (
    <div className="semester-grid">
      <Readiness tasks={tasks} open={open} />
      <div className="min-w-0">
        {counts
          .filter((c) => c.term !== term && c.count > 0)
          .map((c) => (
            <button
              type="button"
              key={c.term}
              className="mb-3 text-sm font-bold underline"
              onClick={() => onTerm(c.term)}
            >
              {termLabel(c.term)} · {c.count} due or overdue
            </button>
          ))}
        <div className="flex gap-1 flex-wrap">
          {totals.map(([name, n]) => (
            <Button
              key={name}
              size="sm"
              aria-pressed={name === filter}
              variant={name === filter ? "default" : "ghost"}
              onClick={() => setFilter(name)}
            >
              {name}
              <span className="max-[440px]:hidden">{n}</span>
            </Button>
          ))}
        </div>
        {filters[filter].map((status) => (
          <TaskGroup key={status} status={status} tasks={tasks} open={open} />
        ))}
        {!tasks.some((t) => filters[filter].includes(t.status)) && (
          <p className="text-muted-foreground mt-6">
            No {filter === "Done" ? "completed" : filter.toLowerCase()} tasks.
          </p>
        )}
        {id && !task && (
          <p role="alert" className="mt-4">
            This reminder is no longer available.{" "}
            <button className="underline" onClick={close}>
              Dismiss
            </button>
          </p>
        )}
      </div>
      {task && (
        <TaskDialog
          key={task.id}
          task={task}
          close={close}
          edit={edit}
          changed={(action) => {
            if (action === "resume" || action === "reopen") setFilter("Open");
            close();
          }}
        />
      )}
    </div>
  );
}
