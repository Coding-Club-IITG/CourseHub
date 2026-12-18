import { filterPending } from "../file/visibility.js";
import { belongsToCourse } from "./membership.js";
import CourseModel from "./course.model.js";
import { getCourseCodeCaseInsensitiveRegex } from "../../utils/course.js";
import logger from "../../utils/logger.js";
import {
  browseChildren,
  computePopulatedFolderSubtreeCount,
} from "../../utils/folder.js";

export async function readCourse(normalizedCode, user) {
  const courseObj = await CourseModel.findOne({
    code: getCourseCodeCaseInsensitiveRegex(normalizedCode),
  })
    .select("name code children")
    .populate(browseChildren())
    .lean();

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

  return courseObj;
}

export function recordCourseOpen(courseObj, user) {
  logger.metric?.("course_opened", {
    value: 1,
    dimensions: {
      courseCode: courseObj.code,
      userEmail: user ? user.email : "guest",
      department: user ? user.department : "unknown",
      semester: user ? user.semester : 0,
    },
  });
}
