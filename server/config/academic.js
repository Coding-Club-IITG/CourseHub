import { dayInIndia, termAt, termId } from "../../ui/academic.mjs";
export {
  dayInIndia as toISTDateString,
  timeZone,
  termId,
  sessions,
  windows,
  indianTime,
  yearChoices,
} from "../../ui/academic.mjs";
let overrides = {},
  versions = new Map();
export function installCalendar(dates, editions) {
  overrides = dates;
  versions = editions;
}
export const academicTerm = (now = new Date()) => termAt(now, overrides);
export const legacyTerm = (date) => termAt(date);
export const activeEdition = (term) => versions.get(termId(term)) || "legacy";
export const historyEdition = (term) =>
  [...versions]
    .filter(([key]) => key < termId(term))
    .sort()
    .map(([, v]) => v)
    .join(",");
export function semesterFor(rollNumber, year, session) {
  const entry = 2000 + Number(String(rollNumber).slice(0, 2));
  return Math.max(
    1,
    2 * (Number(year) - entry) + Number(session === "July-Nov"),
  );
}
export function currentSemester(rollNumber, term = academicTerm()) {
  return semesterFor(rollNumber, term.currentYear, term.session);
}
