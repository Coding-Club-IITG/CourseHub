import EventModel, { EXAM_DATES_ID } from "./event.model.js";
import { toISTDateString } from "../../config/academic.js";

export function formatDates(dates) {
  return {
    midSem: toISTDateString(dates?.midSem),
    endSem: toISTDateString(dates?.endSem),
  };
}

// Old announcements need manual attribution to a semester
export async function findExamDates() {
  return (
    (await EventModel.findById(EXAM_DATES_ID)) ?? (await EventModel.findOne())
  );
}
