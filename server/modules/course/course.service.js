import AppError from "../../utils/app-error.js";
import {
  normalizeCourseCode,
  getCourseCodeCaseInsensitiveRegex,
} from "../../utils/course.js";
import { academicTerm } from "../../config/academic.js";
import { FolderModel } from "./course.model.js";
import CourseModel from "./course.model.js";

// Assign all IDs locally. The parent receives only a fresh, complete subtree.
export function buildYear(name, code) {
  const nodes = [];
  function folder(label, children) {
    const node = new FolderModel({
      name: label,
      courses: [code],
      childType: children ? "Folder" : "File",
      children: children ?? [],
    });
    nodes.push(node);
    return node._id;
  }
  const exams = folder(
    "Exams",
    ["Quiz-1", "MidSem", "Quiz-2", "EndSem"].map((label) => folder(label)),
  );
  folder(name, [
    exams,
    folder("Lectures"),
    folder("Assignments"),
    folder("Resources"),
  ]);
  return nodes;
}

export function courseInput(rawCode, rawName) {
  const code = typeof rawCode === "string" ? normalizeCourseCode(rawCode) : "";
  const name = typeof rawName === "string" ? rawName.trim() : "";
  if (
    !/^[A-Z0-9][A-Z0-9._+-]{0,63}$/.test(code) ||
    !name ||
    name.length > 256 ||
    /[\u0000-\u001f\u007f]/.test(name)
  )
    throw new AppError(400, "Invalid course code or title");
  return { code, name };
}

// Prepare a complete first year before publishing a new course. Never
// backfill or overwrite an existing course as a side effect of looking it up.
export async function provisionCourse(
  rawCode,
  rawName,
  year = academicTerm().currentYear,
) {
  const { code, name } = courseInput(rawCode, rawName);
  const existing = await CourseModel.findOne({
    code: getCourseCodeCaseInsensitiveRegex(code),
  }).lean();
  if (existing) return { created: false, course: existing };
  const nodes = buildYear(String(year), code);
  const root = nodes.at(-1)._id;
  await FolderModel.insertMany(nodes);
  try {
    const course = await CourseModel.create({ code, name, children: [root] });
    return { created: true, course };
  } catch (error) {
    // Only a confirmed uniqueness conflict proves that our new folders
    // were not published. Keep uncertain outcomes for operator review.
    if (error.code !== 11000) throw error;
    const winner = await CourseModel.findOne({ code }).lean();
    if (!winner || winner.children.some((id) => id.equals(root))) throw error;
    await FolderModel.deleteMany({
      _id: { $in: nodes.map((node) => node._id) },
    });
    return { created: false, course: winner };
  }
}

// Legacy operator script only. Application requests use provisionCourse.
export const bootstrapCourseFolders = async (courseCode) => {
  const currentYear = Number(academicTerm().currentYear);
  const targetYears = Array.from({ length: 5 }, (_, i) =>
    (currentYear - i).toString(),
  );

  // Fetch existing course with children names to avoid duplicates (case-insensitive)
  const course = await CourseModel.findOne({
    code: new RegExp("^" + courseCode + "$", "i"),
  }).populate("children", "name");
  if (!course) return [];

  const actualCourseCode = course.code;
  const existingYearNames = course.children.map((child) => child.name);
  const missingYears = targetYears.filter(
    (year) => !existingYearNames.includes(year),
  );

  if (missingYears.length === 0) return [];

  const newYearFolderIds = [];

  for (const year of missingYears) {
    const nodes = buildYear(year, actualCourseCode);
    await FolderModel.insertMany(nodes);
    const yearFolder = nodes.at(-1);
    newYearFolderIds.push(yearFolder._id);
  }

  // Update Course with ONLY the newly created year folders
  await CourseModel.findOneAndUpdate(
    { _id: course._id },
    { $push: { children: { $each: newYearFolderIds } } },
  );

  return newYearFolderIds;
};
