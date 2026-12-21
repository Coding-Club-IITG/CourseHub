import { operation, person, record } from "../operations/record.js";
import { createHash } from "node:crypto";
import { previousNames, reserveCode } from "./alias.js";
import Course, { FolderModel, FileModel } from "./course.model.js";
import { readBranch } from "../folder/branch.js";
import { targetCourses } from "./membership.js";
import { commitRemoval, removalFields, removeFiles } from "../file/removal.js";
import User from "../user/user.model.js";
import Contribution from "../contribution/contribution.model.js";
import {
  getCourseCodeCaseInsensitiveRegex,
  normalizeCourseCode,
} from "../../utils/course.js";
import { courseCode } from "../../utils/content-fields.js";
import AppError from "../../utils/app-error.js";

const conflict = () =>
  new AppError(409, "Check course references and review the retirement again.");
const idOf = (entry) => String(entry._id);

async function plan(rawCode, session = null) {
  const code = courseCode(rawCode);
  const matches = await Course.find({
    code: getCourseCodeCaseInsensitiveRegex(code),
  })
    .session(session)
    .limit(2)
    .lean();
  if (!matches.length) throw new AppError(404, "Course not found");
  if (matches.length !== 1) throw conflict();
  const course = matches[0],
    folders = [],
    fileIds = new Set();
  for (const root of course.children) {
    const tree = await readBranch(root, session);
    folders.push(...tree.folders);
    for (const id of tree.files) fileIds.add(id);
  }
  const ids = folders.map(idOf),
    files = [...fileIds];
  if (new Set(ids).size !== ids.length) throw conflict();
  const names = [
    ...new Set([code, ...(await previousNames(course._id, session))]),
  ].sort();
  const filter = { $in: names.map(getCourseCodeCaseInsensitiveRegex) };
  const paths = await targetCourses(ids, { session });
  const containers = await FolderModel.find({
    childType: "File",
    children: { $in: files },
  })
    .session(session)
    .select("children")
    .sort({ _id: 1 })
    .lean();
  const records = await FileModel.find({ _id: { $in: files } })
    .session(session)
    .select(removalFields)
    .sort({ _id: 1 })
    .lean();
  const batches = await Contribution.find({ courseCode: filter })
    .session(session)
    .select("parentFolder files")
    .sort({ _id: 1 })
    .lean();
  if (records.length !== files.length) throw conflict();
  const shared = new Set(),
    exclusive = [],
    survivors = new Map();
  for (const folder of folders) {
    const id = idOf(folder),
      codes = paths.get(id);
    if (
      !codes?.has(code) ||
      folder.courses.some((c) => !codes.has(normalizeCourseCode(c)))
    )
      throw conflict();
    codes.delete(code);
    if (codes.size) shared.add(id);
    else exclusive.push(id);
  }
  // Stop if another course still links to a folder marked for deletion
  if (
    exclusive.length &&
    ((await Course.exists({
      _id: { $ne: course._id },
      children: { $in: exclusive },
    }).session(session)) ||
      (await FolderModel.exists({
        childType: "Folder",
        _id: { $nin: ids },
        children: { $in: exclusive },
      }).session(session)))
  )
    throw conflict();
  const other = await targetCourses(
    containers.map(idOf).filter((id) => !paths.has(id)),
    { session },
  );
  for (const folder of containers) {
    const id = idOf(folder),
      codes = paths.get(id) ?? other.get(id);
    if (!codes || (!paths.has(id) && (!codes.size || codes.has(code))))
      throw conflict();
    if (!codes.size) continue;
    for (const child of folder.children) {
      const key = String(child);
      if (!fileIds.has(key)) continue;
      if (!survivors.has(key)) survivors.set(key, new Map());
      survivors.get(key).set(id, [...codes].sort()[0]);
    }
  }
  const remove = records.filter((f) => !survivors.has(idOf(f)));
  const keep = [];
  for (const batch of batches) {
    if (batch.files.some((id) => !fileIds.has(String(id)))) throw conflict();
    const left = batch.files.map(String).filter((id) => survivors.has(id));
    if (!left.length) continue;
    // Keep the batch together under a parent shared by all its files
    const parents = survivors.get(left[0]);
    const parent = [String(batch.parentFolder), ...parents.keys()].find((p) =>
      left.every((id) => survivors.get(id).has(p)),
    );
    if (!parent) throw conflict();
    keep.push({
      _id: batch._id,
      files: left,
      parentFolder: parent,
      courseCode: parents.get(parent),
    });
  }
  const revision = createHash("sha256")
    .update(
      JSON.stringify({
        course,
        folders,
        exclusive,
        shared: [...shared],
        records,
        containers,
        batches,
        keep,
        names,
      }),
    )
    .digest("hex");
  return {
    course,
    code,
    filter,
    keep,
    exclusive,
    shared: [...shared],
    remove,
    batches,
    impact: {
      revision,
      files: remove.length,
      preserved: survivors.size,
      folders: exclusive.length,
      shared: shared.size,
    },
  };
}

export async function previewRetirement(req, res) {
  const { impact } = await plan(req.params.code);
  res.set("Cache-Control", "private, no-store").json(impact);
}

async function removeReferences(filter, session) {
  const match = { code: filter };
  const paths = [
    "courses",
    "readOnly",
    "previousCourses",
    "previousCourses.courses",
    "favourites",
  ];
  const count = await User.countDocuments({
    $or: paths.map((path) => ({ [path + ".code"]: filter })),
  }).session(session);
  if (!count) return 0;
  await User.updateMany(
    { "previousCourses.courses.code": filter },
    { $pull: { "previousCourses.$[term].courses": match } },
    { session, arrayFilters: [{ "term.courses": { $elemMatch: match } }] },
  );
  await User.updateMany(
    {
      $or: paths
        .filter((p) => !p.includes("."))
        .map((p) => ({ [p + ".code"]: filter })),
    },
    {
      $pull: {
        courses: match,
        readOnly: match,
        previousCourses: match,
        favourites: match,
      },
    },
    { session },
  );
  return count;
}

export async function retireCourse(req, res) {
  const key = courseCode(req.params.code);
  if (typeof req.body?.revision !== "string")
    throw new AppError(400, "Preview this retirement first");
  const result = await commitRemoval(async (session) => {
    const {
      course,
      code,
      filter,
      keep,
      exclusive,
      shared,
      remove,
      batches,
      impact,
    } = await plan(key, session);
    if (impact.revision !== req.body.revision) throw conflict();
    const op = operation(person(req.admin), "Course retirement", code, {
      bulk: true,
      courses: [code],
    });
    const reserved = await reserveCode(code, course._id, session);
    await removeFiles(remove, op, session);
    for (const { _id, files, parentFolder, courseCode } of keep) {
      const update = await Contribution.updateOne(
        { _id, files, courseCode: filter },
        { $set: { courseCode, parentFolder, remaining: 0 } },
        { session },
      );
      if (!update.matchedCount) throw conflict();
    }
    const dropped = await Contribution.deleteMany(
      {
        _id: { $in: batches.map((b) => b._id) },
        courseCode: filter,
        files: { $size: 0 },
      },
      { session },
    );
    if (dropped.deletedCount + keep.length !== batches.length) throw conflict();
    const result = await Course.deleteOne(
      {
        _id: course._id,
        code: course.code,
        children: course.children,
      },
      { session },
    );
    if (!result.deletedCount) throw conflict();

    await FolderModel.updateMany(
      { _id: { $in: shared } },
      { $pull: { courses: filter } },
      { session },
    );
    const deleted = await FolderModel.deleteMany(
      { _id: { $in: exclusive } },
      { session },
    );
    if (deleted.deletedCount !== exclusive.length) throw conflict();
    const affectedUsers = await removeReferences(filter, session);
    await record(session, op, {
      fields: { course: "Retired", ...(reserved && { reserved: code }) },
      counts: {
        students: affectedUsers,
        removed: remove.length,
        preserved: impact.preserved,
        folders: deleted.deletedCount,
        shared: shared.length,
        reassigned: keep.length,
        dropped: dropped.deletedCount,
      },
    });
    return {
      affectedUsers,
      cleanupPending: remove.length,
      preserved: impact.preserved,
    };
  });
  res.status(result.cleanupPending ? 202 : 200).json(result);
}
