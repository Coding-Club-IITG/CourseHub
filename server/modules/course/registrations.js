import User from "../user/user.model.js";
import { academicTerm, currentSemester } from "../../config/academic.js";
import {
  registeredCatalogue,
  resolveCourseNames,
} from "./registered-catalogue.js";
import { randomUUID } from "node:crypto";
import { Schema, model } from "mongoose";
import { registrationTable } from "../../services/registrations.js";
import { normalizeCourseCode } from "../../utils/course.js";
import AppError from "../../utils/app-error.js";
import CourseAllotment from "./course-allotment.model.js";

// A single publication point per period, including the freshness stamp.
// Prior individual registrations remain the fallback for unpublished terms.
const Edition = model(
  "RegistrationEdition",
  new Schema(
    {
      _id: String,
      session: String,
      year: Number,
      version: String,
      verifiedAt: Date,
      students: Schema.Types.Mixed,
    },
    { versionKey: false },
  ),
);
const key = (session, year) => session + "/" + year;
const slot = (roll) => "r" + roll;
const unavailable = () =>
  new AppError(
    503,
    "Registration data incomplete. Retaining the last verified records.",
  );

export async function recordsFor(rolls, period = {}) {
  const projection = { _id: 1, year: 1, session: 1, verifiedAt: 1 };
  for (const roll of rolls) projection["students." + slot(roll)] = 1;
  const [terms, legacy] = await Promise.all([
    Edition.find(period, projection).lean(),
    CourseAllotment.find({ ...period, rollNumber: { $in: rolls } })
      .select("courses rollNumber session year updatedAt")
      .lean(),
  ]);
  const rows = new Map(
    legacy.map((row) => [
      key(row.session, row.year) + "/" + row.rollNumber,
      row,
    ]),
  );
  for (const { _id, session, year, students, verifiedAt } of terms) {
    for (const rollNumber of rolls) {
      const courses = students?.[slot(rollNumber)];
      if (courses)
        rows.set(_id + "/" + rollNumber, {
          session,
          year,
          rollNumber,
          courses,
          verifiedAt,
        });
    }
  }
  return [...rows.values()];
}

async function download(session, year) {
  const table = await registrationTable(session, year);
  const students = {};
  for (const [roll, courses] of table)
    students[slot(roll)] = [...courses.keys()].sort();
  return students;
}

export async function publishRegistrations({ session, currentYear }) {
  const year = Number(currentYear),
    _id = key(session, year);
  const [previous, legacy, students] = await Promise.all([
    Edition.findById(_id).lean(),
    CourseAllotment.find({ session, year }).select("rollNumber courses").lean(),
    download(session, year),
  ]);
  const prior = {
    ...Object.fromEntries(
      legacy.map((row) => [slot(row.rollNumber), row.courses]),
    ),
    ...previous?.students,
  };
  let drops = 0;
  for (const [roll, codes] of Object.entries(prior)) {
    if (!students[roll]) throw unavailable();
    for (const code of codes)
      if (!students[roll].includes(normalizeCourseCode(code))) drops++;
  }
  // Check reductions against a second, independent complete response.
  if (drops) {
    const repeat = await download(session, year);
    if (
      Object.keys(students).length !== Object.keys(repeat).length ||
      Object.keys(students).some(
        (roll) => students[roll].join() !== repeat[roll]?.join(),
      )
    )
      throw unavailable();
  }
  if (Buffer.byteLength(JSON.stringify(students)) > 12 * 1024 * 1024)
    throw unavailable();
  const codes = new Set(Object.values(students).flat());
  const catalogue = await registeredCatalogue(codes, year);
  const active = academicTerm();
  if (key(active.session, active.currentYear) !== _id) throw unavailable();
  const version = randomUUID(),
    verifiedAt = new Date();
  const changed = await Edition.updateOne(
    { _id, version: previous?.version ?? null },
    { $set: { year, session, version, verifiedAt, students } },
    { upsert: !previous },
  );
  if (!changed.matchedCount && !changed.upsertedCount) throw unavailable();
  const updated = await refreshLists(students, catalogue, verifiedAt);
  return {
    updated,
    session,
    year,
    version,
    verifiedAt,
    students: Object.keys(students).length,
    drops,
  };
}

// Student lists are a display cache. The published edition is authoritative.
// Replaying a sync repairs an interrupted refresh without rewriting unchanged lists.
async function refreshLists(students, catalogue, verifiedAt) {
  const profiles = User.find({
    rollNumber: { $in: Object.keys(students).map((k) => Number(k.slice(1))) },
  })
    .select("courses rollNumber semester refreshCoursesRequested")
    .lean()
    .cursor();
  const operations = [];
  let updated = 0;
  async function flush() {
    if (!operations.length) return;
    const result = await User.bulkWrite(operations);
    updated += result.modifiedCount;
    if (result.matchedCount !== operations.length)
      throw new AppError(
        409,
        "Course lists changed during publication. Retry the refresh.",
      );
    operations.length = 0;
  }
  for await (const student of profiles) {
    const courses = resolveCourseNames(
      students[slot(student.rollNumber)],
      catalogue,
    );
    const semester = currentSemester(
      student.rollNumber,
      academicTerm(verifiedAt),
    );
    if (
      !student.refreshCoursesRequested &&
      student.semester === semester &&
      student.courses?.length === courses.length &&
      courses.every(
        ({ code, name }, i) =>
          student.courses[i]?.code === code &&
          student.courses[i]?.name === name,
      )
    )
      continue;
    operations.push({
      updateOne: {
        filter: { _id: student._id, courses: student.courses },
        update: {
          $set: {
            courses,
            semester,
            currentCoursesSyncedAt: verifiedAt,
            refreshCoursesRequested: false,
          },
        },
      },
    });
    if (operations.length === 200) await flush();
  }
  await flush();
  return updated;
}
