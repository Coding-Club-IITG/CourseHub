export const timeZone = "Asia/Kolkata";
const calendar = new Intl.DateTimeFormat("en-IN", {
  timeZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function toISTDateString(date) {
  if (!date) return "";
  const fields = {};
  for (const part of calendar.formatToParts(date))
    fields[part.type] = part.value;
  return [fields.year, fields.month, fields.day].join("-");
}

// Capture once per operation so a refresh spanning midnight writes to the
// same term that it requested from the academic portal.
export function academicTerm(now = new Date()) {
  const day = toISTDateString(now);
  return {
    currentYear: day.slice(0, 4),
    session: day.slice(5) < "07-24" ? "Jan-May" : "July-Nov",
  };
}

export function semesterFor(rollNumber, year, session) {
  const entry = 2000 + Number(String(rollNumber).slice(0, 2));
  const semester = 2 * (Number(year) - entry) + Number(session === "July-Nov");
  return Math.max(1, semester);
}

export function currentSemester(rollNumber, term = academicTerm()) {
  return semesterFor(rollNumber, term.currentYear, term.session);
}
