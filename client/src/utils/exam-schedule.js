export const timeZone = "Asia/Kolkata";
const calendar = new Intl.DateTimeFormat("en-CA", {
  timeZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export function examDay(date = new Date()) {
  const fields = Object.fromEntries(
    calendar.formatToParts(date).map(({ type, value }) => [type, value]),
  );
  return [fields.year, fields.month, fields.day].join("-");
}

export function daysUntil(day, today = examDay()) {
  if (!day) return null;
  const difference = Date.parse(day) - Date.parse(today);
  return Number.isFinite(difference) ? difference / 86400000 : null;
}

// Two IST calendar midnights are exactly 24 hours apart.
export function nextDayDelay(now = Date.now()) {
  return (
    Date.parse(examDay(new Date(now)) + "T00:00:00+05:30") + 86400000 - now
  );
}
