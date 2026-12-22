import { atomic, record } from "../operations/record.js";
import { availableCode } from "./alias.js";
import { courseInput } from "../../utils/content-fields.js";
import { getCourseCodeCaseInsensitiveRegex } from "../../utils/course.js";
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
export async function provisionCourse(rawCode, rawName, op, year) {
  const { code, name } = courseInput(rawCode, rawName);
  const existing = await CourseModel.exists({
    code: getCourseCodeCaseInsensitiveRegex(code),
  });
  if (existing) return false;
  try {
    return await atomic(async (session) => {
      await availableCode(code, null, session);
      const nodes = buildYear(String(year), code);
      await FolderModel.insertMany(nodes, { session });
      await CourseModel.create([{ code, name, children: [nodes.at(-1)._id] }], {
        session,
      });
      await record(session, op, { counts: { created: 1 } });
      return true;
    });
  } catch (error) {
    if (error.code !== 11000 || !error.keyPattern?.code) throw error;
    if (!(await CourseModel.exists({ code }))) throw error;
    return false;
  }
}
