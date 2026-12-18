import { audience, studentSchedule } from "./timetable.js";
import EventModel, { EXAM_DATES_ID } from "./event.model.js";
import AppError from "../../utils/app-error.js";

import { academicTerm } from "../../config/academic.js";

import { parseISTDate, formatDates, findExamDates } from "./dates.js";
function parseDateGroup(group, label) {
  const midSem = parseISTDate(group?.midSem);
  const endSem = parseISTDate(group?.endSem);
  if (!midSem || !endSem) throw new AppError(400, `Invalid ${label} dates`);
  if (endSem < midSem)
    throw new AppError(
      400,
      `${label} end-sem date cannot be before mid-sem date`,
    );
  return { midSem, endSem };
}

async function GetExamDates(req, res) {
  const period = academicTerm();
  const group = audience(req.user, period);
  const [announced, schedule] = await Promise.all([
    findExamDates(),
    studentSchedule(req.user, period, group),
  ]);
  return res
    .set("Cache-Control", "private, no-store")
    .json({ dates: announced?.[group] ?? {}, schedule });
}

async function GetAdminExamDates(req, res) {
  const event = await findExamDates();
  return res.json({
    term: academicTerm(),
    firstYearDates: formatDates(event?.firstYearDates),
    otherDates: formatDates(event?.otherDates),
  });
}

async function UpsertExamDates(req, res) {
  const { firstYearDates, otherDates } = req.body;
  const update = {
    firstYearDates: parseDateGroup(firstYearDates, "1st year"),
    otherDates: parseDateGroup(otherDates, "2nd+ year"),
  };
  const upsert = () =>
    EventModel.findOneAndUpdate(
      { _id: EXAM_DATES_ID },
      { $set: update },
      { upsert: true, returnDocument: "after" },
    );
  let event;
  try {
    event = await upsert();
  } catch (err) {
    // A concurrent first save inserted the record between our match and insert; retry as an update.
    if (err.code !== 11000) throw err;
    event = await upsert();
  }
  return res.json({
    firstYearDates: formatDates(event.firstYearDates),
    otherDates: formatDates(event.otherDates),
  });
}

async function CreateEvent(req, res) {
  const content = req.body;
  const event = await EventModel.create(content);
  return res.status(201).json({ event });
}

export default {
  GetExamDates,
  GetAdminExamDates,
  UpsertExamDates,
  CreateEvent,
};
