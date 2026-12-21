import { atomic, record } from "../operations/record.js";
import { availableCode } from "./alias.js";
import { courseInput } from "../../utils/content-fields.js";
import { getCourseCodeCaseInsensitiveRegex } from "../../utils/course.js";
import { academicTerm, yearChoices } from "../../config/academic.js";
import { FolderModel } from "./course.model.js";
import CourseModel from "./course.model.js";

// Build from the leaves up so the last folder is the year root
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

// Only new courses get a year folder here
export async function provisionCourse(
  rawCode,
  rawName,
  op,
  year = academicTerm().currentYear,
) {
  const { code, name } = courseInput(rawCode, rawName);
  const existing = await CourseModel.findOne({
    code: getCourseCodeCaseInsensitiveRegex(code),
  }).lean();
  if (existing) return { created: false, course: existing };
  try {
    return await atomic(async (session) => {
      await availableCode(code, null, session);
      const nodes = buildYear(String(year), code);
      await FolderModel.insertMany(nodes, { session });
      const [course] = await CourseModel.create(
        [{ code, name, children: [nodes.at(-1)._id] }],
        { session },
      );
      await record(
        session,
        op.bulk
          ? op
          : { ...op, target: code, targetId: course._id, courses: [code] },
        op.bulk
          ? { counts: { created: 1 } }
          : { fields: { title: name }, counts: { folders: nodes.length } },
      );
      return { created: true, course };
    });
  } catch (error) {
    if (error.code !== 11000 || !error.keyPattern?.code) throw error;
    const winner = await CourseModel.findOne({ code }).lean();
    if (!winner) throw error;
    return { created: false, course: winner };
  }
}

// Backfill missing years only from the maintenance script
export const bootstrapCourseFolders = async (courseCode) => {
  const currentYear = Number(academicTerm().currentYear);
  const targetYears = yearChoices(currentYear);
  const course = await CourseModel.findOne({
    code: getCourseCodeCaseInsensitiveRegex(courseCode),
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

  await CourseModel.findOneAndUpdate(
    { _id: course._id },
    { $push: { children: { $each: newYearFolderIds } } },
  );

  return newYearFolderIds;
};
