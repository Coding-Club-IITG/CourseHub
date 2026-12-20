import Course, { FolderModel } from "../course/course.model.js";
import { aliasTarget } from "../course/alias.js";
import { belongsToCourse } from "../course/membership.js";
import { coursePattern } from "../../utils/content-fields.js";
import {
  courseLabel,
  getCourseCodeCaseInsensitiveRegex,
} from "../../utils/course.js";
import { objectId, requireInput } from "./input.js";

export function locationInput(value) {
  const { code, path } = value || {};
  requireInput(
    typeof code === "string" &&
      coursePattern.test(code) &&
      Array.isArray(path) &&
      path.length <= 32 &&
      path.every(objectId) &&
      new Set(path).size === path.length,
    "Choose a valid course or folder.",
  );
  return { code, path };
}

export async function lookup({ code, path }, list = false, session = null) {
  const load = (filter) =>
    Course.findOne(filter).select("code name children").session(session).lean();
  let course = await load({ code: getCourseCodeCaseInsensitiveRegex(code) });
  if (!course) {
    const alias = await aliasTarget(code);
    if (alias) course = await load({ _id: alias });
  }
  if (!course) return null;
  const label = courseLabel(course);
  const folders = path.length
    ? await FolderModel.find({ _id: { $in: path } })
        .select("courses name childType children")
        .session(session)
        .lean()
    : [];
  const labels = [];
  let ids = course.children;
  for (const id of path) {
    const folder = folders.find((row) => String(row._id) === id);
    if (
      !ids.some((child) => String(child) === id) ||
      !belongsToCourse(folder, label.code)
    )
      return null;
    labels.push(folder.name);
    ids = folder.childType === "Folder" ? folder.children : [];
  }
  const result = { code: label.code, name: label.name, path, labels };
  if (list) {
    const rows = ids.length
      ? await FolderModel.find({ _id: { $in: ids } })
          .select("name courses")
          .lean()
      : [];
    result.children = rows
      .filter((f) => belongsToCourse(f, label.code))
      .map(({ _id, name }) => ({ _id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }
  return result;
}
