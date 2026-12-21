import { Schema, model } from "mongoose";
import AppError from "../../utils/app-error.js";
import { coursePattern } from "../../utils/content-fields.js";
import { normalizeCourseCode } from "../../utils/course.js";
import Course from "./course.model.js";

// Aliases point directly to courses so renames never form a chain
// A retired code stays reserved even after its course is gone
const Alias = model(
  "CourseAlias",
  new Schema(
    {
      _id: { type: String, match: coursePattern },
      course: {
        type: Schema.Types.ObjectId,
        ref: Course.modelName,
        required: true,
      },
    },
    { versionKey: false },
  ),
);

export async function reserveCode(code, course, session) {
  const saved = await Alias.findOneAndUpdate(
    { _id: code },
    { $setOnInsert: { course } },
    {
      session,
      upsert: true,
      returnDocument: "after",
      runValidators: true,
      includeResultMetadata: true,
    },
  ).lean();
  if (String(saved.value.course) !== String(course))
    throw new AppError(409, "Course code already reserved");
  return !!saved.lastErrorObject.upserted;
}

export async function availableCode(code, except, session) {
  const entry = await Alias.findById(code)
    .session(session ?? null)
    .lean();
  if (entry && String(entry.course) !== String(except))
    throw new AppError(409, "Course code is reserved. Use its current code.");
}

export async function aliasTarget(code) {
  return (await Alias.findById(code).lean())?.course;
}

export async function aliasesFor(codes, session = null) {
  const filter = codes
    ? { _id: { $in: [...codes].map(normalizeCourseCode) } }
    : {};
  const rows = await Alias.find(filter)
    .session(session)
    .populate("course", "code name")
    .lean();
  return new Map(rows.map((row) => [row._id, row.course]));
}

export function canonicalCodes(raw, aliases) {
  const codes = new Set();
  for (const value of raw) {
    const key = normalizeCourseCode(value);
    const code = aliases.has(key)
      ? normalizeCourseCode(aliases.get(key)?.code)
      : key;
    if (code) codes.add(code);
  }
  return codes;
}

export function previousNames(course, session = null) {
  return Alias.distinct("_id", { course }).session(session);
}
