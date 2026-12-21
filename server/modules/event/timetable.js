import { Term as Timetable } from "../academic/store.js";
import { courseSyncPlan } from "../../utils/course-history.js";
import {
  termId,
  indianTime,
  currentSemester,
  windows,
} from "../../config/academic.js";
import { coursePattern } from "../../utils/content-fields.js";
import { normalizeCourseCode } from "../../utils/course.js";
import { aliasesFor } from "../course/alias.js";
const id = ({ session, year, group }) => [year, session, group].join("/");
export function publishedTimetable(term) {
  return Timetable.findById(id(term)).select("current version").lean();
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
// Use the same offering, exception and fallback rules in registration previews
export function examLookup({ courses, exams, offerings, events }, canonical) {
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
  return (code, assignment, type) =>
    groups.has(code)
      ? eventFor(groups.get(code), assignment, slots, changes, type)
      : slots.get(legacy.get(code) + "/" + type);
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
  const aliases = await aliasesFor();
  const canonical = (code) =>
    aliases.has(code) ? aliases.get(code)?.code : code;
  const lookup = examLookup(record.current, canonical);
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
      const row = lookup(code, course.offeringId, type);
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
