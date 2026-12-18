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
