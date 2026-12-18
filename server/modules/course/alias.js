import { Schema, model } from "mongoose";
import AppError from "../../utils/app-error.js";
import { coursePattern } from "../../utils/content-fields.js";
import { normalizeCourseCode } from "../../utils/course.js";
import Course from "./course.model.js";

// Each historical name points to a stable document, never another name.
// A missing target reserves the retired name without granting any rights.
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

export async function reserveCode(code, course) {
  const saved = await Alias.findOneAndUpdate(
    { _id: code },
    { $setOnInsert: { course } },
    { upsert: true, returnDocument: "after", runValidators: true },
  ).lean();
  if (String(saved.course) !== String(course))
    throw new AppError(409, "Course code already reserved");
}

export async function availableCode(code, except) {
  const entry = await Alias.findById(code).lean();
  if (entry && String(entry.course) !== String(except))
    throw new AppError(409, "Course code is reserved. Use its current code.");
}

export async function aliasTarget(code) {
  return (await Alias.findById(code).lean())?.course;
}

export async function aliasesFor(codes) {
  const filter = codes
    ? { _id: { $in: [...codes].map(normalizeCourseCode) } }
    : {};
  const rows = await Alias.find(filter).populate("course", "code name").lean();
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

export function previousNames(course) {
  return Alias.distinct("_id", { course });
}
