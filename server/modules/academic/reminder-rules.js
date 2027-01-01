import {
  defaultStart,
  dayInIndia,
  indianTime,
  windows,
} from "../../../ui/academic.mjs";
import { fingerprint } from "./validate.js";

const registrationChecks = {
  registration: "Verify semester registrations",
  lateRegistration: "Refresh after late registration",
  adjustment: "Review course adjustments",
  firstHalfDrop: "Refresh after first-half drops",
  halfRegistration: "Refresh half-semester registrations",
  fullDrop: "Refresh after full-course drops",
  secondHalfDrop: "Refresh after second-half drops",
};

export const calendarChecks = [
  ...Object.keys(registrationChecks),
  "courseSelection",
  "discrepancy",
];

function shift(date, days) {
  return dayInIndia(new Date(indianTime(date).getTime() + days * 86400000));
}

// All labels sent to Discord come from these rules
export function semesterTasks(
  term,
  source,
  lastFull,
  titles,
  today,
  automated = false,
) {
  const {
    calendar = [],
    dates = {},
    cutoff,
    offerings,
    slots,
    meta = {},
  } = source ?? {};
  const start = cutoff || defaultStart(term);
  const prep = shift(start, -30);
  const handover = shift(start, -7);
  const teaching = calendar.find(
    (row) => row.milestone === "instruction",
  )?.startDate;
  const tasks = new Map();
  function add(id, date, title, detail, editor, options = {}) {
    tasks.set(id, { id, term, date, title, detail, editor, ...options });
  }
  add(
    "calendar",
    prep,
    "Academic calendar",
    "Publish the calendar and check the rollover date.",
    "calendar",
    { ready: true, automatic: calendar.length > 0 },
  );
  add(
    "offerings",
    prep,
    "Titles and offerings",
    titles
      ? "Publish the courses offered this semester."
      : "Import reference names under Courses before publishing offerings.",
    titles ? "offerings" : "courses",
    { ready: true, automatic: !!(titles && offerings) },
  );
  add(
    "slots",
    prep,
    "Exam slots",
    "Publish the official slot table. Omit unconfirmed times.",
    "slots",
    { ready: true, automatic: !!slots },
  );
  add(
    "handover",
    handover,
    "Prepare the BR handover",
    "Request the approved roster and check unresolved course names.",
    "students",
  );
  add(
    "rollover",
    start,
    "Semester rollover",
    "The semester changes automatically at midnight IST.",
    "settings",
    { ready: true, automatic: today >= start },
  );
  add(
    "access",
    start,
    "Check access after rollover",
    "Check an ordinary student's course list and a BR's access to earlier years.",
    "students",
  );
  const firstDay = teaching && teaching > start ? teaching : start;
  add(
    "br",
    firstDay,
    "Review BR access",
    "Check incoming and outgoing representatives.",
    "students",
    { ready: true },
  );
  add(
    "folders",
    firstDay,
    "Check course year folders",
    "Check the folders for courses with verified enrolments.",
    "courses",
    { ready: true, blocked: !lastFull },
  );
  function roster(kind, date) {
    if (automated) return;
    // One full export can cover multiple groups with the same deadline
    const due = date < start ? start : date;
    add(
      kind + "-" + due,
      due,
      registrationChecks[kind],
      "Check the roster and review changes to course access.",
      "registrations",
      {
        ready: kind === "registration",
        automatic: !!lastFull && lastFull >= due,
        verified: lastFull,
      },
    );
  }
  if (!calendar.some((row) => row.milestone === "registration"))
    roster("registration", firstDay);
  for (const { milestone, endDate } of calendar) {
    if (Object.hasOwn(registrationChecks, milestone))
      roster(milestone, endDate);
    if (milestone === "courseSelection")
      add(
        "selection-" + endDate,
        endDate,
        "Check provisional registrations",
        "Confirm the term and investigate unlisted codes. Wait for rollover before publishing.",
        "registrations",
      );
    if (milestone === "discrepancy")
      add(
        "discrepancy-" + endDate,
        endDate,
        "Check registration discrepancies",
        "Review reported errors with Academic Courses and verify each correction.",
        "corrections",
      );
  }
  const schedule = fingerprint(
    ["offerings", "slots", "events", "timetable"].map(
      (k) => meta[k]?.revision || meta[k]?.at,
    ),
  );
  for (const kind of windows) {
    const first = dates[kind];
    if (!first) continue;
    const label = kind === "midSem" ? "mid-sem" : "end-sem";
    add(
      kind + "-notice",
      shift(first, -14),
      "Check the " + label + " timetable",
      "Compare IITG's detailed notice with the published slots. Snooze if it is still unavailable.",
      "slots",
      { schedule },
    );
    add(
      kind + "-revision",
      shift(first, -3),
      "Recheck " + label + " changes",
      "Check revised notices and confirm affected sections before changing times.",
      "events",
      { schedule },
    );
  }
  const end = calendar.find((row) => row.milestone === "endSem")?.endDate;
  if (end)
    add(
      "closeout",
      end,
      "Prepare the next semester",
      "Review outstanding work and collect the next regular semester's calendar.",
      "next",
    );
  return [...tasks.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export const taskBasis = (task) => fingerprint([task.date, task.schedule]);
export function taskStatus(task, record, today) {
  const { schedule, ...item } = task;
  const basis = taskBasis(task);
  const current = record?.basis === basis ? record : null;
  const manual = task.automatic === undefined;
  const done = manual ? current?.action === "complete" : task.automatic;
  const until = current?.until > today && !done ? current.until : null;
  const status = done
    ? "done"
    : until
      ? "snoozed"
      : today < task.date
        ? "upcoming"
        : today === task.date
          ? "today"
          : "overdue";
  const revision = fingerprint([
    basis,
    record?.version,
    status,
    task.blocked,
    task.verified,
  ]);
  return {
    ...item,
    status,
    manual,
    revision,
    until,
    by: manual || until ? current?.by : undefined,
    at: manual || until ? current?.at : undefined,
  };
}
