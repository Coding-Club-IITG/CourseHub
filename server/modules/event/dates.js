import EventModel, { EXAM_DATES_ID } from "./event.model.js";
import { toISTDateString } from "../../config/academic.js";
export function parseISTDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return null;
  const date = new Date(`${value}T00:00:00+05:30`);
  if (isNaN(date.getTime()) || toISTDateString(date) !== value) return null;
  return date;
}

export function formatDates(dates) {
  return {
    midSem: toISTDateString(dates?.midSem),
    endSem: toISTDateString(dates?.endSem),
  };
}

// Falls back to the legacy record until the fixed-_id migration has run.
export async function findExamDates() {
  return (
    (await EventModel.findById(EXAM_DATES_ID)) ?? (await EventModel.findOne())
  );
}
