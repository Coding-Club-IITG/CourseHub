import { registrationSyncEnabled } from "../../services/registration-portal.js";
import {
  atomic,
  operation,
  person,
  record as recordChange,
} from "../operations/record.js";
import { adjacentTerm } from "../../../ui/academic.mjs";
import { randomUUID } from "node:crypto";
import { model, Schema } from "mongoose";
import {
  academicTerm,
  indianTime,
  termId,
  toISTDateString,
} from "../../config/academic.js";
import { Edition } from "../course/registrations.js";
import { Catalogue, Term, stale } from "./store.js";
import { check, period } from "./validate.js";
import { semesterTasks, taskBasis, taskStatus } from "./reminder-rules.js";

const decision = {
  by: String,
  at: Date,
  action: String,
  until: String,
  basis: String,
};
const Reminder = model(
  "SemesterReminder",
  new Schema(
    {
      _id: String,
      version: String,
      ...decision,
      history: [new Schema(decision, { _id: false })],
    },
    { versionKey: false },
  ),
);

const editionId = (term) => term.split("/").reverse().join("/");
const key = (t) => t.term + "/" + t.id;

// Project counts on the database server and never load student lists
async function loadTasks(terms, today) {
  const [termsData, editions, titles] = await Promise.all([
    Term.aggregate([
      { $match: { _id: { $in: terms.map((t) => t + "/shared") } } },
      {
        $project: {
          calendar: { $ifNull: ["$current.calendar", []] },
          dates: { $ifNull: ["$current.dates", {}] },
          cutoff: "$current.cutoff",
          slots: { $size: { $ifNull: ["$current.exams", []] } },
          offerings: { $size: { $ifNull: ["$current.offerings", []] } },
          meta: 1,
        },
      },
    ]),
    Edition.find({
      _id: { $in: terms.map(editionId) },
    })
      .select("source.lastFull")
      .lean(),
    Catalogue.exists({ _id: "titles", "current.names.0": { $exists: true } }),
  ]);
  const tasks = terms.flatMap((term) =>
    semesterTasks(
      term,
      termsData.find((row) => row._id === term + "/shared"),
      editions.find((row) => row._id === editionId(term))?.source?.lastFull,
      !!titles,
      today,
      registrationSyncEnabled() &&
        term >= termId(academicTerm(indianTime(today))),
    ),
  );
  const records = await Reminder.find({ _id: { $in: tasks.map(key) } })
    .select("-history")
    .lean();
  const saved = new Map(records.map((row) => [row._id, row]));
  return tasks.map((task) => {
    const record = saved.get(key(task));
    return { task, record, item: taskStatus(task, record, today) };
  });
}

export async function reminderList(selected, now = new Date()) {
  const today = toISTDateString(now);
  const active = academicTerm(now);
  const current = termId(active),
    next = adjacentTerm(current);
  const terms = [current, next];
  if (selected !== undefined) {
    period(selected);
    if (!terms.includes(selected)) terms.push(selected);
  }
  const all = (await loadTasks(terms, today)).map((row) => row.item);
  const open = all.filter(
    (t) =>
      [current, next].includes(t.term) &&
      ["today", "overdue"].includes(t.status),
  );
  const counts = [current, next].map((term) => ({
    term,
    count: open.filter((t) => t.term === term).length,
  }));
  const term =
    selected ??
    open.sort((a, b) => a.date.localeCompare(b.date))[0]?.term ??
    current;
  return {
    today,
    current,
    counts,
    term,
    tasks: all.filter((t) => t.term === term),
    due: open.filter((t) => t.status === "today"),
  };
}

export async function updateReminder(req, res) {
  const { term, id, revision, action, until } = req.body ?? {};
  period(term);
  const now = new Date(),
    today = toISTDateString(now);
  const row = (await loadTasks([term], today)).find((r) => r.item.id === id);
  if (!row || row.item.revision !== revision) throw stale();
  const { item, record, task } = row;
  switch (action) {
    case "complete":
      check(
        item.manual && !item.blocked && item.status !== "done",
        "This task cannot be marked done.",
      );
      break;
    case "reopen":
      check(
        item.manual && item.status === "done",
        "Only completed manual checks can be reopened.",
      );
      break;
    case "snooze":
      check(
        item.status !== "done" &&
          typeof until === "string" &&
          indianTime(until) &&
          until > today,
        "Choose a future day in IST.",
      );
      break;
    case "resume":
      check(item.status === "snoozed", "This task is not snoozed.");
      break;
    default:
      check(false, "Unknown reminder action.");
  }
  const change = {
    basis: taskBasis(task),
    by: req.admin.userId,
    at: now,
    action,
    until: action === "snooze" ? until : null,
  };
  try {
    await atomic(async (session) => {
      const result = await Reminder.updateOne(
        { _id: key(task), version: record?.version ?? null },
        {
          $set: { ...change, version: randomUUID() },
          $push: { history: change },
        },
        { session, upsert: !record },
      );
      if (!result.matchedCount && !result.upsertedCount) throw stale();
      const labels = {
        complete: "Reminder completed",
        reopen: "Reminder reopened",
        snooze: "Reminder snoozed",
        resume: "Reminder resumed",
      };
      await recordChange(
        session,
        operation(person(req.admin), labels[action], task.title, {
          targetId: key(task),
          term,
        }),
        {
          fields: {
            date: task.date,
            ...(change.until && { until: change.until }),
          },
        },
      );
    });
  } catch (err) {
    if (err.code === 11000) throw stale();
    throw err;
  }
  res.set("Cache-Control", "private, no-store").json({ success: true });
}
