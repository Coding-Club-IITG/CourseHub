import { audience, studentSchedule } from "./timetable.js";
import EventModel, { EXAM_DATES_ID } from "./event.model.js";
import AppError from "../../utils/app-error.js";

import { academicTerm } from "../../config/academic.js";

import { parseISTDate, formatDates, findExamDates } from "./dates.js";
function parseDateGroup(group, label) {
  function parse(field) {
    const value = group?.[field];
    if (value === "") return null;
    const date = parseISTDate(value);
    if (!date) throw new AppError(400, "Invalid " + label + " dates");
    return date;
  }
  const midSem = parse("midSem"),
    endSem = parse("endSem");
  if (endSem && midSem && endSem < midSem)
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
  const dates = formatDates(announced?.[group]);
  const provisional = {};
  for (const exam of ["midSem", "endSem"]) {
    if (schedule?.starts[exam]) dates[exam] = schedule.starts[exam];
    else if (dates[exam]) provisional[exam] = true;
  }
  return res
    .set("Cache-Control", "private, no-store")
    .json({ dates, provisional, schedule });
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

export default {
  GetExamDates,
  GetAdminExamDates,
  UpsertExamDates,
};
