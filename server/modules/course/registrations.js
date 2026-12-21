import { Schema, model } from "mongoose";

import { academicTerm } from "../../config/academic.js";
import { normalizeCourseCode } from "../../utils/course.js";
import { previousNames, aliasesFor, canonicalCodes } from "./alias.js";
import CourseAllotment, { rosterCollation } from "./course-allotment.model.js";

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

function activePeriod() {
  const { currentYear, session } = academicTerm();
  return { year: Number(currentYear), session };
}

export async function currentCodes(roll) {
  const rows = await recordsFor([roll], activePeriod());
  const codes = rows.flatMap((row) => row.courses);
  return [...canonicalCodes(codes, await aliasesFor(codes))].map((code) => ({
    code,
  }));
}

let roster;
async function activeRoster({ year, session }) {
  const id = key(session, year);
  const cached = roster;
  const [edition] = await Edition.aggregate([
    { $match: { _id: id } },
    {
      $project: {
        version: 1,
        students:
          cached?.id === id && cached.version
            ? {
                $cond: [
                  { $eq: ["$version", cached.version] },
                  "$$REMOVE",
                  "$students",
                ],
              }
            : 1,
      },
    },
  ]);
  if (!edition) return null;
  if (cached?.id === id && cached.version && cached.version === edition.version)
    return cached;
  const covered = new Set();
  const byCode = new Map();
  for (const [roll, list] of Object.entries(edition.students ?? {})) {
    covered.add(roll);
    for (const raw of list) {
      const code = normalizeCourseCode(raw);
      if (!byCode.has(code)) byCode.set(code, new Set());
      byCode.get(code).add(roll);
    }
  }
  roster = { id, version: edition.version, covered, byCode };
  return roster;
}

export async function currentStudentCount(course) {
  const period = activePeriod();
  const codes = new Set(
    [course.code, ...(await previousNames(course._id))].map(
      normalizeCourseCode,
    ),
  );
  const [edition, legacy] = await Promise.all([
    activeRoster(period),
    CourseAllotment.distinct("rollNumber", {
      ...period,
      courses: { $in: [...codes] },
    }).collation(rosterCollation),
  ]);
  if (!edition) return legacy.length;
  // Alias and current codes can both be present for one roll
  const rolls = new Set();
  for (const code of codes)
    for (const roll of edition.byCode.get(code) ?? []) rolls.add(roll);
  for (const roll of legacy)
    if (!edition.covered.has(slot(roll))) rolls.add(slot(roll));
  return rolls.size;
}
