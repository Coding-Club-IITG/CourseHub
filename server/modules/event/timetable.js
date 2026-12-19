import {
  fingerprint as signature,
  checkTime,
  validateEvents,
  slotPattern,
} from "../academic/validate.js";
import { Term as Timetable, saveTerm, stale } from "../academic/store.js";
import { courseSyncPlan } from "../../utils/course-history.js";
import {
  termId,
  indianTime,
  currentSemester,
  windows,
} from "../../config/academic.js";
import { Readable } from "node:stream";

import { readRows } from "../../middleware/csv.js";
import { coursePattern } from "../../utils/content-fields.js";
import { normalizeCourseCode } from "../../utils/course.js";
import AppError from "../../utils/app-error.js";
import { aliasesFor } from "../course/alias.js";
const bad = (message) => {
  throw new AppError(400, message);
};
const id = ({ session, year, group }) => [year, session, group].join("/");
function scope(input) {
  const { session, year, group } = input;
  if (
    group !== "shared" ||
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
    // Keep punctuation in section codes and flag conflicting time slots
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
    if (!slots.has(slot) || !windows.includes(type))
      bad("Exams row " + line + " needs a mapped slot and midSem or endSem.");
    if (entries.has(key))
      bad("Exams row " + line + " repeats a slot and exam type.");
    checkTime({ slot, date, start, end }, termId(term));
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

const tableData = (current) =>
  current?.exams?.length
    ? {
        courses: current.courses ?? [],
        exams: current.exams,
        starts: current.starts,
      }
    : null;
const summary = (record) => ({
  version: record?.version ?? null,
  current: tableData(record?.current),
  previous: tableData(record?.previous),
});
async function commit(req, term, old, current) {
  validateEvents(
    old?.current?.events ?? [],
    old?.current?.offerings ?? [],
    termId(term),
    current.exams,
  );
  return saveTerm(req, term, old, current, "timetable");
}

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
    if (!tableData(old?.previous) || old.version !== input.version)
      throw stale();
    return res.json(
      summary(await commit(req, term, old, tableData(old.previous))),
    );
  }
  if (!["preview", "publish"].includes(input.action))
    bad("Choose a timetable action.");
  const next = await parse(input, term);
  const announced = old?.current?.dates ?? {};
  const warnings = [];
  for (const type of windows) {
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
      windows.some((type) => !scheduled.has(slot + "/" + type)),
    )
    .map(([code]) => code);
  const now = new Map(next.courses),
    changed =
      old?.current?.courses
        ?.filter(([code, slot]) => now.get(code) !== slot)
        .map(([code]) => code) ?? [];

  // Changes to the timetable or announced dates require a new preview
  const revision = signature([
    String(req.admin._id),
    term,
    old?.version,
    next,
    announced,
  ]);
  if (input.action === "preview")
    return res.json({ revision, preview: next, warnings, missing, changed });
  if (input.revision !== revision) throw stale();
  return res.json(summary(await commit(req, term, old, next)));
}

export function audience(user, period) {
  const degree = String(user.degree ?? "")
    .toLowerCase()
    .replace(/[\s.-]/g, "");
  return degree === "btech" && currentSemester(user.rollNumber, period) <= 2
    ? "firstYearDates"
    : "otherDates";
}

// Prefer the assigned offering. Without one, only show times all matching offerings share
export function eventFor(offerings, assignment, slots, changes, type) {
  const matches = assignment
    ? offerings.filter((o) => o.offeringId === assignment)
    : offerings;
  if (!matches.length) return null;
  const rows = matches.map((o) => {
    const change = changes.get(o.offeringId + "/" + type);
    if (change) {
      if (change.status !== "scheduled") return null;
      if (change.date)
        return { ...change, slot: change.slot || o.examSlot || "" };
      return slots.get(change.slot + "/" + type);
    }
    if (
      o.duration === "unknown" ||
      (o.duration === "pre" && type !== "midSem") ||
      (o.duration === "post" && type !== "endSem")
    )
      return null;
    return slots.get(o.examSlot + "/" + type);
  });
  const first = rows[0];
  return first &&
    rows.every(
      (row) =>
        row &&
        row.date === first.date &&
        row.start === first.start &&
        row.end === first.end &&
        row.slot === first.slot,
    )
    ? first
    : null;
}
let cached;
async function currentSchedule(period) {
  const id = termId(period) + "/shared";
  // Only read the full offering list again after a publication
  if (cached?._id === id) {
    const head = await Timetable.findById(id).select("version").lean();
    if (head && cached?.version === head.version) return cached;
  }
  cached = await Timetable.findById(id).select("current version").lean();
  return cached;
}
export async function studentSchedule(user, period) {
  const shared = await currentSchedule(period);
  const dates = shared?.current?.dates ?? {};
  let record = shared;
  if (!shared?.current?.exams?.length && !shared?.current?.events?.length) {
    record = await publishedTimetable({
      year: period.currentYear,
      session: period.session,
      group: audience(user, period),
    });
  }
  if (!record?.current || courseSyncPlan(user, period).current)
    return { dates, schedule: null };
  const { courses, exams, offerings, events } = record.current;
  const aliases = await aliasesFor();
  const canonical = (code) =>
    aliases.has(code) ? aliases.get(code)?.code : code;
  const groups = new Map();
  for (const item of offerings ?? []) {
    const code = canonical(item.code);
    if (!code) continue;
    if (!groups.has(code)) groups.set(code, []);
    groups.get(code).push(item);
  }
  const legacy = new Map();
  for (const [raw, slot] of courses ?? []) {
    const code = canonical(raw);
    if (code) legacy.set(code, legacy.has(code) ? null : slot);
  }
  const slots = new Map((exams ?? []).map((e) => [e.slot + "/" + e.type, e]));
  const changes = new Map(
    (events ?? []).map((e) => [e.offeringId + "/" + e.window, e]),
  );
  const schedule = {
    version: record.version,
    starts: dates,
    midSem: [],
    endSem: [],
    missing: { midSem: [], endSem: [] },
  };
  const seen = new Set();
  for (const [courseIndex, course] of (user.courses ?? []).entries()) {
    const code = normalizeCourseCode(course.code);
    if (!coursePattern.test(code) || seen.has(code)) continue;
    seen.add(code);
    for (const type of windows) {
      const row = groups.has(code)
        ? eventFor(groups.get(code), course.offeringId, slots, changes, type)
        : slots.get(legacy.get(code) + "/" + type);
      if (!row) {
        schedule.missing[type].push(code);
        continue;
      }
      schedule[type].push({
        courseIndex,
        code,
        name: course.name,
        slot: row.slot,
        date: row.date,
        time: row.start + "-" + row.end,
        timestamp: indianTime(row.date, row.start).getTime(),
      });
    }
  }
  for (const type of windows)
    schedule[type].sort((a, b) => a.timestamp - b.timestamp);
  return { dates, schedule };
}
