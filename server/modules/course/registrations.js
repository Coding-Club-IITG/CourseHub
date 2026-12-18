import { Schema, model } from "mongoose";

import CourseAllotment from "./course-allotment.model.js";

// Publish the whole term in one write
export const Edition = model(
  "RegistrationEdition",
  new Schema(
    {
      _id: String,
      session: String,
      year: Number,
      version: String,
      verifiedAt: Date,
      students: Schema.Types.Mixed,
      offerings: Schema.Types.Mixed,
      source: Schema.Types.Mixed,
    },
    { versionKey: false },
  ),
);
const key = (session, year) => session + "/" + year;
const slot = (roll) => "r" + roll;
export async function recordsFor(rolls, period = {}) {
  const projection = { version: 1, _id: 1, year: 1, session: 1, verifiedAt: 1 };
  for (const roll of rolls) {
    projection["students." + slot(roll)] = 1;
    projection["offerings." + slot(roll)] = 1;
  }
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
  for (const {
    _id,
    session,
    year,
    students,
    verifiedAt,
    offerings,
    version,
  } of terms) {
    for (const rollNumber of rolls) {
      const courses = students?.[slot(rollNumber)];
      if (courses)
        rows.set(_id + "/" + rollNumber, {
          session,
          year,
          rollNumber,
          courses,
          version,
          assignments: offerings?.[slot(rollNumber)] ?? [],
          verifiedAt,
        });
    }
  }
  return [...rows.values()];
}
