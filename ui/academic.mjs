export const timeZone = "Asia/Kolkata";
export const sessions = ["Jan-May", "July-Nov"];
export const rollovers = ["01-01", "07-24"];
export const windows = ["midSem", "endSem"];

export const yearChoices = (year) =>
  Array.from({ length: 5 }, (_, index) => String(Number(year) - index));
const calendar = new Intl.DateTimeFormat("en-CA", {
  timeZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function dayInIndia(value = new Date()) {
  if (!value) return "";
  const fields = Object.fromEntries(
    calendar.formatToParts(value).map(({ type, value }) => [type, value]),
  );
  return [fields.year, fields.month, fields.day].join("-");
}

export function indianTime(day, clock = "00:00") {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(clock)
  )
    return null;
  const date = new Date(day + "T" + clock + ":00+05:30");
  return Number.isFinite(date.getTime()) && dayInIndia(date) === day
    ? date
    : null;
}

export const termId = ({ currentYear, year, session }) =>
  [currentYear ?? year, session].join("/");

export const defaultStart = (term) =>
  term.slice(0, 4) + "-" + rollovers[sessions.indexOf(term.split("/")[1])];

// CourseHub tracks the two regular semesters
export function adjacentTerm(term, step = 1) {
  const [year, session] = term.split("/");
  const position = sessions.indexOf(session) + step;
  return termId({
    year: Number(year) + Math.floor(position / sessions.length),
    session: sessions[(position + sessions.length) % sessions.length],
  });
}

export function termAt(now, overrides = {}) {
  const day = dayInIndia(now),
    year = Number(day.slice(0, 4));
  for (const currentYear of [String(year), String(year - 1)]) {
    for (const session of [sessions[1], sessions[0]]) {
      const term = { currentYear, session },
        id = termId(term);
      if (day >= (overrides[id] || defaultStart(id))) return term;
    }
  }
}
