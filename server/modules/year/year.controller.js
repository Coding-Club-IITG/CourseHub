import CourseModel from "../course/course.model.js";
import {
  normalizeCourseCode,
  getCourseCodeCaseInsensitiveRegex,
} from "../../utils/course.js";
import { createYearFolderWithDefaultStructure } from "../course/course.service.js";

async function addYear(req, res) {
  const { name, course } = req.body;
  const code = normalizeCourseCode(course);
  const parent = await CourseModel.findOne({
    code: getCourseCodeCaseInsensitiveRegex(code),
  });
  if (!parent) return res.status(404).json({ message: "Course not found" });
  const newYear = await createYearFolderWithDefaultStructure(name, code);
  parent.children.push(newYear._id);
  await parent.save();
  return res.json(newYear);
}

export { addYear };
