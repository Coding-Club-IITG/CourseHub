import { termAt, termId, defaultStart } from "../../ui/academic.mjs";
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
  versions = new Map(),
  fullRosters = new Set();
export function installCalendar(dates, editions, rosters = new Set()) {
  overrides = dates;
  versions = editions;
  fullRosters = rosters;
}
export const academicTerm = (now = new Date()) => termAt(now, overrides);
export const termStart = (term) => overrides[term] || defaultStart(term);
export const activeEdition = (term) => versions.get(termId(term)) ?? null;
export const hasRegistrationRoster = () =>
  fullRosters.has(termId(academicTerm()));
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
