import { calendarChecks } from "./reminder-rules.js";
import {
  academicTerm,
  indianTime,
  installCalendar,
  termId,
  windows,
} from "../../config/academic.js";
import { adjacentTerm, defaultStart } from "../../../ui/academic.mjs";
import { Catalogue, Term } from "./store.js";
import { Edition } from "../course/registrations.js";
import { installTitles } from "../../utils/course.js";
import { check, unique, inSession } from "./validate.js";

let titleVersion;
let refreshing;
export async function refreshAcademicData() {
  // Serialize refreshes so an older read cannot replace a newer publication
  const read = async () => {
    const [terms, editions, ref] = await Promise.all([
      Term.find({ _id: /\/shared$/ })
        .select("current.cutoff")
        .lean(),
      Edition.find().select("year session version source.lastFull").lean(),
      Catalogue.findOne({
        _id: "titles",
        ...(titleVersion && { version: { $ne: titleVersion } }),
      })
        .select("version current")
        .lean(),
    ]);
    const cutoffs = {};
    for (const { _id, current } of terms)
      if (current?.cutoff) cutoffs[_id.slice(0, -7)] = current.cutoff;
    installCalendar(
      cutoffs,
      new Map(editions.map((e) => [termId(e), e.version])),
      new Set(editions.filter((e) => e.source?.lastFull).map((e) => termId(e))),
    );
    if (ref) {
      installTitles(ref.current);
      titleVersion = ref.version;
    }
  };
  refreshing = (refreshing ?? Promise.resolve()).then(read, read);
  return refreshing;
}
export const milestones = [
  ...calendarChecks,
  "instruction",
  "break",
  ...windows,
];
export function calendarDates(rows, term) {
  unique(rows, (r) => [r.scope, r.milestone, r.startDate].join("/"));
  const dates = {};
  const prepared = term.endsWith("/Jan-May")
    ? Number(term.slice(0, 4)) - 1 + "-12"
    : term.slice(0, 4) + "-06";
  const previous = adjacentTerm(term, -1);
  for (const { milestone, scope, startDate, endDate } of rows) {
    // Course selection can close during the preceding term
    const validDay = (day) =>
      inSession(day, term) ||
      (milestone === "courseSelection" && inSession(day, previous)) ||
      (milestone === "registration" &&
        day.startsWith(prepared + "-") &&
        indianTime(day));
    check(
      scope &&
        milestones.includes(milestone) &&
        startDate <= endDate &&
        validDay(startDate) &&
        validDay(endDate),
      "Check milestone dates and semester",
    );
    if (windows.includes(milestone)) {
      check(scope === "all" && !dates[milestone], "Use one common exam window");
      dates[milestone] = startDate;
    }
  }
  const mid = rows.find((r) => r.milestone === "midSem");
  if (mid && dates.endSem)
    check(mid.endDate < dates.endSem, "Exam periods overlap");
  return dates;
}
export function verifyCutoff(term, old, value) {
  const date = value || defaultStart(term);
  check(inSession(date, term), "Choose a date in the selected session");
  if (date !== (old || defaultStart(term))) {
    check(
      term > termId(academicTerm()) && indianTime(date) > new Date(),
      "Only future cutoffs can change",
    );
  }
  return value || null;
}
