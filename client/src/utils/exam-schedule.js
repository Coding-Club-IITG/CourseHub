import { dayInIndia as examDay, indianTime } from "../../../ui/academic.mjs";
export { examDay };
export { timeZone } from "../../../ui/academic.mjs";
export function daysUntil(day, today = examDay()) {
  if (!day) return null;
  const difference = Date.parse(day) - Date.parse(today);
  return Number.isFinite(difference) ? difference / 86400000 : null;
}

// The countdown rolls over at midnight IST
export function nextDayDelay(now = Date.now()) {
  return indianTime(examDay(new Date(now))).getTime() + 86400000 - now;
}
