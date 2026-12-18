import { availableCode } from "./alias.js";
import { courseCode } from "../../utils/content-fields.js";
import CourseModel, { FolderModel } from "./course.model.js";
import Contribution from "../contribution/contribution.model.js";
import { readBranch } from "../folder/branch.js";
import { belongsToCourse } from "./membership.js";
import AppError from "../../utils/app-error.js";
import {
  getCourseTitle,
  getCourseCodeCaseInsensitiveRegex,
  normalizeCourseCode,
} from "../../utils/course.js";

const linking = new Map();
const yearName = (doc) => doc.name.trim().toLowerCase();
const find = (code) =>
  CourseModel.findOne({ code: getCourseCodeCaseInsensitiveRegex(code) })
    .select("code children name")
    .lean();

async function replaceable(year, target) {
  const { ids, folders, files } = await readBranch(year._id);
  const code = normalizeCourseCode(target.code);
  if (
    files.length ||
    folders.some(
      (node) => node.courses.length !== 1 || !belongsToCourse(node, code),
    )
  )
    return null;
  const references = await Promise.all([
    CourseModel.exists({ _id: { $ne: target._id }, children: { $in: ids } }),
    FolderModel.exists({ _id: { $nin: ids }, children: { $in: ids } }),
    Contribution.exists({ parentFolder: { $in: ids } }),
  ]);
  if (
    target.children.some(
      (id) => String(id) !== String(year._id) && ids.includes(String(id)),
    )
  )
    return null;
  return references.some(Boolean) ? null : ids;
}

async function link(targetCode, sourceCode, preview) {
  const [target, source] = await Promise.all([
    find(targetCode),
    find(sourceCode),
  ]);
  if (!source) throw new AppError(404, "Legacy course not found");
  if (!target) await availableCode(targetCode);
  const existing = target?.children ?? [];
  const attached = new Set(existing.map(String));
  const additions = source.children.filter((id) => !attached.has(String(id)));
  const conflicts = new Set();
  const removed = new Set();
  const included = new Set();
  const years = [];
  if (additions.length) {
    const oldYears = await FolderModel.find({ _id: { $in: existing } })
      .select("name")
      .lean();
    for (const root of additions) {
      const branch = await readBranch(root);
      if (branch.folders.some((node) => !belongsToCourse(node, sourceCode)))
        throw new AppError(
          409,
          "Check legacy folder membership before linking",
        );
      const year = branch.folders[0];
      years.push(year.name);
      for (const id of branch.ids) included.add(id);
      for (const prior of oldYears) {
        if (
          yearName(year) !== yearName(prior) ||
          removed.has(String(prior._id))
        )
          continue;
        const empty = await replaceable(prior, target);
        if (empty) for (const id of empty) removed.add(id);
        else conflicts.add(prior.name);
      }
    }
  }
  const impact = {
    years,
    conflicts: [...conflicts],
    emptyFolders: removed.size,
  };
  if (preview || (target && !additions.length))
    return { course: target, impact };

  // Adding a reference does not combine the two registration records.
  if (included.size) {
    await FolderModel.updateMany(
      { _id: { $in: [...included] }, courses: { $ne: targetCode } },
      { $addToSet: { courses: targetCode } },
    );
  }
  const children = [
    ...existing.filter((id) => !removed.has(String(id))),
    ...additions,
  ];
  const course = target
    ? await CourseModel.findOneAndUpdate(
        { _id: target._id, children: existing },
        { $set: { children } },
        { returnDocument: "after" },
      )
    : await CourseModel.create({
        name: getCourseTitle(targetCode),
        code: targetCode,
        children,
      });
  if (!course)
    throw new AppError(409, "Target changed. Review the link again.");
  if (removed.size) {
    await FolderModel.deleteMany({
      _id: { $in: [...removed] },
      courses: [targetCode],
      $or: [{ childType: "Folder" }, { children: { $size: 0 } }],
    });
  }
  return { course, impact };
}

export async function linkCourses(target, source, preview = false) {
  const code = courseCode(target);
  const legacy = courseCode(source);
  if (!code || !legacy || code === legacy)
    throw new AppError(400, "Enter two different course codes");
  if (preview) return link(code, legacy, true);

  while (linking.has(code)) await linking.get(code);
  let release;
  linking.set(
    code,
    new Promise((resolve) => {
      release = resolve;
    }),
  );
  try {
    return await link(code, legacy, false);
  } finally {
    linking.delete(code);
    release();
  }
}
