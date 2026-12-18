import { createHash, randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import { model, Schema } from "mongoose";
import { academicTerm, currentSemester } from "../../config/academic.js";
import { readRows } from "../../middleware/csv.js";
import { coursePattern } from "../../utils/content-fields.js";
import { normalizeCourseCode } from "../../utils/course.js";
import AppError from "../../utils/app-error.js";
import { aliasesFor } from "../course/alias.js";
import { parseISTDate, formatDates, findExamDates } from "./dates.js";

// The current revision and its predecessor move together in a single write.
const Timetable = model(
  "Timetable",
  new Schema(
    {
      _id: String,
      version: String,
      current: Schema.Types.Mixed,
      previous: Schema.Types.Mixed,
    },
    { versionKey: false, timestamps: true },
  ),
);
const bad = (message) => {
  throw new AppError(400, message);
};
const stale = () =>
  new AppError(409, "Review the updated timetable before publishing again.");
const groups = ["firstYearDates", "otherDates"];
const exams = ["midSem", "endSem"];
const clock = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const slotPattern = /^[A-Z0-9][A-Z0-9._+-]{0,23}$/;
const id = ({ session, year, group }) => [year, session, group].join("/");
const signature = (value) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");

function scope(input) {
  const { session, year, group } = input;
  if (
    !groups.includes(group) ||
    !["Jan-May", "July-Nov"].includes(session) ||
    !Number.isInteger(year) ||
    year < 2000 ||
    year > 2100
  )
    bad("Choose a valid term and audience.");
  return { session, year, group };
}
async function table(text, name, header) {
  if (typeof text !== "string" || !text.trim())
    bad("Choose the " + name + " CSV.");
  const rows = await readRows(
    Readable.from([Buffer.from(text.replace(/^\uFEFF/, ""))]),
  );
  const count = header.split(",").length;
  if (
    rows[0].length !== count ||
    rows
      .shift()
      .map((v) => v.trim().toLowerCase())
      .join(",") !== header ||
    !rows.length
  )
    bad("Use the " + name + " template and include data.");
  return rows.map((cells, i) => {
    if (
      cells.length !== count ||
      cells.some((v) => !v.trim() || v.includes("\ufffd"))
    )
      bad(name + " row " + (i + 2) + " has missing or invalid fields.");
    return cells.map((v) => v.trim());
  });
}

async function parse(input, term) {
  const [mapping, dates] = await Promise.all([
    table(input.courses, "Courses", "course,slot"),
    table(input.exams, "Exams", "slot,type,date,start,end"),
  ]);
  const aliases = await aliasesFor(mapping.map(([code]) => code));
  const courses = new Map(),
    seen = new Map(),
    entries = new Map(),
    starts = {};
  for (const [index, [raw, value]] of mapping.entries()) {
    const key = normalizeCourseCode(raw),
      slot = value.toUpperCase(),
      line = index + 2;
    if (!coursePattern.test(key) || !slotPattern.test(slot))
      bad("Courses row " + line + " has an invalid course or slot.");
    const code = aliases.has(key) ? aliases.get(key)?.code : key;
    if (!code) bad("Courses row " + line + " uses a retired course.");
    if (courses.has(code))
      bad(
        "Courses row " +
          line +
          " repeats a course. Resolve its slot before publication.",
      );
    // Punctuation remains significant. Flag similar codes pointing to
    // different slots instead of guessing which section a student attends.
    const similar = code.replace(/\.+$/, "");
    if (seen.has(similar) && seen.get(similar) !== slot)
      bad(
        "Courses row " +
          line +
          " has an ambiguous slot for " +
          raw +
          ". Review both course codes.",
      );
    seen.set(similar, slot);
    courses.set(code, slot);
  }
  const slots = new Set(courses.values());
  for (const [index, [value, type, date, start, end]] of dates.entries()) {
    const slot = value.toUpperCase(),
      line = index + 2,
      key = slot + "/" + type;
    if (!slots.has(slot) || !exams.includes(type))
      bad("Exams row " + line + " needs a mapped slot and midSem or endSem.");
    if (entries.has(key))
      bad("Exams row " + line + " repeats a slot and exam type.");
    const day = parseISTDate(date);
    if (
      !day ||
      academicTerm(day).session !== term.session ||
      Number(date.slice(0, 4)) !== term.year
    )
      bad("Exams row " + line + " is outside the selected term.");
    if (!clock.test(start) || !clock.test(end) || start >= end)
      bad("Exams row " + line + " needs a valid time range in IST.");
    entries.set(key, { slot, type, date, start, end });
    if (!starts[type] || date < starts[type]) starts[type] = date;
  }
  for (const slot of slots) {
    const mid = entries.get(slot + "/midSem"),
      end = entries.get(slot + "/endSem");
    if (!mid && !end) bad("No exam times for slot " + slot + ".");
    if (mid && end && mid.date + mid.end > end.date + end.start)
      bad("Check exam order for slot " + slot + ".");
  }
  return { courses: [...courses], exams: [...entries.values()], starts };
}
export function publishedTimetable(term) {
  return Timetable.findById(id(term)).select("current version").lean();
}

async function commit(term, old, current) {
  const version = randomUUID();
  try {
    const result = await Timetable.updateOne(
      { _id: id(term), version: old?.version ?? null },
      { $set: { version, current, previous: old?.current ?? null } },
      { upsert: !old },
    );
    if (!result.matchedCount && !result.upsertedCount) throw stale();
  } catch (error) {
    if (error.code === 11000) throw stale();
    throw error;
  }
  return { version, current, previous: old?.current ?? null };
}

const summary = (record) => ({
  version: record?.version ?? null,
  current: record?.current ?? null,
  previous: record?.previous ?? null,
});
export async function timetableAdmin(req, res) {
  res.set("Cache-Control", "private, no-store");
  const input =
      req.method === "GET"
        ? { ...req.query, year: Number(req.query.year), action: "read" }
        : (req.body ?? {}),
    term = scope(input);
  const old = await Timetable.findById(id(term)).lean();
  if (input.action === "read") return res.json(summary(old));
  if (input.action === "revert") {
    if (!old?.previous || old.version !== input.version) throw stale();
    return res.json(summary(await commit(term, old, old.previous)));
  }
  if (!["preview", "publish"].includes(input.action))
    bad("Choose a timetable action.");
  const next = await parse(input, term);
  const announced = formatDates((await findExamDates())?.[term.group]);
  const warnings = [];
  for (const type of exams) {
    if (
      announced[type] &&
      next.starts[type] &&
      announced[type] !== next.starts[type]
    )
      warnings.push(
        type +
          " starts on " +
          next.starts[type] +
          " instead of the announced " +
          announced[type] +
          ".",
      );
  }
  const scheduled = new Set(next.exams.map((row) => row.slot + "/" + row.type));
  const missing = next.courses
    .filter(([, slot]) =>
      exams.some((type) => !scheduled.has(slot + "/" + type)),
    )
    .map(([code]) => code);
  const now = new Map(next.courses),
    changed =
      old?.current?.courses
        .filter(([code, slot]) => now.get(code) !== slot)
        .map(([code]) => code) ?? [];
  const revision = signature([term, old?.version, next, announced]);
  if (input.action === "preview")
    return res.json({ revision, preview: next, warnings, missing, changed });
  if (input.revision !== revision) throw stale();
  return res.json(summary(await commit(term, old, next)));
}

export function audience(user, period) {
  const degree = String(user.degree ?? "")
    .toLowerCase()
    .replace(/[\s.-]/g, "");
  return degree === "btech" && currentSemester(user.rollNumber, period) <= 2
    ? "firstYearDates"
    : "otherDates";
}

export async function studentSchedule(user, period, group) {
  const record = await publishedTimetable({
    year: period.currentYear,
    session: period.session,
    group,
  });
  if (!record?.current) return null;
  const { courses, exams, starts } = record.current;
  const aliases = await aliasesFor(new Set(courses.map(([code]) => code)));
  const byCode = new Map();
  for (const [code, slot] of courses) {
    const current = aliases.has(code) ? aliases.get(code)?.code : code;
    if (current) byCode.set(current, byCode.has(current) ? null : slot);
  }
  const bySlot = new Map(exams.map((row) => [row.slot + "/" + row.type, row]));
  const schedule = {
    version: record.version,
    starts,
    midSem: [],
    endSem: [],
    missing: { midSem: [], endSem: [] },
  };
  const seen = new Set();
  for (const [courseIndex, course] of (user.courses ?? []).entries()) {
    const code = normalizeCourseCode(course?.code);
    if (!coursePattern.test(code) || seen.has(code)) continue;
    seen.add(code);
    const slot = byCode.get(code);
    for (const type of ["midSem", "endSem"]) {
      const row = slot && bySlot.get(slot + "/" + type);
      if (!row) {
        schedule.missing[type].push(code);
        continue;
      }
      schedule[type].push({
        courseIndex,
        code,
        name: course.name,
        slot,
        date: row.date,
        time: row.start + "-" + row.end,
        timestamp: Date.parse(row.date + "T" + row.start + ":00+05:30"),
      });
    }
  }
  for (const type of ["midSem", "endSem"])
    schedule[type].sort((a, b) => a.timestamp - b.timestamp);
  return schedule;
}
