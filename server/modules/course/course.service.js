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
