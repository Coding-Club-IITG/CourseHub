import { aliasTarget } from "./alias.js";
import { filterPending } from "../file/visibility.js";
import { belongsToCourse } from "./membership.js";
import CourseModel from "./course.model.js";
import {
  normalizeCourseCode,
  getCourseCodeCaseInsensitiveRegex,
  courseLabel,
} from "../../utils/course.js";
import {
  browseChildren,
  computePopulatedFolderSubtreeCount,
} from "../../utils/folder.js";

export async function readCourse(normalizedCode, user) {
  const load = (filter) =>
    CourseModel.findOne(filter)
      .select("name code children")
      .populate(browseChildren())
      .lean();
  let courseObj = await load({
    code: getCourseCodeCaseInsensitiveRegex(normalizedCode),
  });
  // Try old course codes only after a direct lookup misses
  if (!courseObj) {
    const id = await aliasTarget(normalizedCode);
    if (!id) return null;
    courseObj = await load({ _id: id });
    if (!courseObj) return null;
    normalizedCode = normalizeCourseCode(courseObj.code);
  }

  const sortYear = (a, b) => {
    if (a?.name > b?.name) return 1;
    else if (a?.name < b?.name) return -1;
    else return 1;
  };

  if (courseObj?.children && courseObj.children.length > 0) {
    courseObj.children = courseObj.children.filter((folder) =>
      belongsToCourse(folder, normalizedCode),
    );
    await filterPending(courseObj.children, user);
    for (const childFolder of courseObj.children) {
      computePopulatedFolderSubtreeCount(childFolder, normalizedCode);
    }
    if (courseObj.children.length > 1) {
      courseObj.children.sort(sortYear);
    }
  }

  return courseObj && courseLabel(courseObj);
}
