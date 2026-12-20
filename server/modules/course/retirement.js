import {
  atomic,
  operation,
  person,
  finish,
  record,
} from "../operations/record.js";
import { createHash } from "node:crypto";
import { previousNames, reserveCode } from "./alias.js";
import Course, { FolderModel, FileModel } from "./course.model.js";
import { readBranch } from "../folder/branch.js";
import { targetCourses } from "./membership.js";
import { removeFile } from "../file/removal.js";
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
const retiring = new Set();

async function plan(rawCode) {
  const code = courseCode(rawCode);
  const matches = await Course.find({
    code: getCourseCodeCaseInsensitiveRegex(code),
  })
    .limit(2)
    .lean();
  if (!matches.length) throw new AppError(404, "Course not found");
  if (matches.length !== 1) throw conflict();
  const course = matches[0],
    folders = [],
    fileIds = new Set();
  for (const root of course.children) {
    const tree = await readBranch(root);
    folders.push(...tree.folders);
    for (const id of tree.files) fileIds.add(id);
  }
  const ids = folders.map(idOf),
    files = [...fileIds];
  if (new Set(ids).size !== ids.length) throw conflict();
  const names = [
    ...new Set([code, ...(await previousNames(course._id))]),
  ].sort();
  const filter = { $in: names.map(getCourseCodeCaseInsensitiveRegex) };
  const [paths, containers, records, batches] = await Promise.all([
    targetCourses(ids),
    FolderModel.find({ childType: "File", children: { $in: files } })
      .select("children")
      .sort({ _id: 1 })
      .lean(),
    FileModel.find({ _id: { $in: files } })
      .select("name fileId isVerified")
      .sort({ _id: 1 })
      .lean(),
    Contribution.find({ courseCode: filter })
      .select("parentFolder files")
      .sort({ _id: 1 })
      .lean(),
  ]);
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
    })) ||
      (await FolderModel.exists({
        childType: "Folder",
        _id: { $nin: ids },
        children: { $in: exclusive },
      })))
  )
    throw conflict();
  const other = await targetCourses(
    containers.map(idOf).filter((id) => !paths.has(id)),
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
    folders,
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

async function removeReferences(filter, op) {
  const match = { code: filter };
  const paths = [
    "courses",
    "readOnly",
    "previousCourses",
    "previousCourses.courses",
    "favourites",
  ];
  let affected = 0,
    last;
  const either = paths.map((path) => ({ [path + ".code"]: filter }));
  while (true) {
    const ids = await User.find({
      $or: either,
      ...(last && { _id: { $gt: last } }),
    })
      .sort({ _id: 1 })
      .limit(500)
      .select("_id")
      .lean();
    if (!ids.length) break;
    last = ids.at(-1)._id;
    affected += await atomic(async (session) => {
      const batch = { _id: { $in: ids.map((r) => r._id) } };
      const count = await User.countDocuments({
        ...batch,
        $or: either,
      }).session(session);
      if (!count) return 0;
      await User.updateMany(
        { ...batch, "previousCourses.courses.code": filter },
        { $pull: { "previousCourses.$[term].courses": match } },
        { session, arrayFilters: [{ "term.courses": { $elemMatch: match } }] },
      );
      await User.updateMany(
        {
          ...batch,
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
      await record(session, op, { counts: { students: count } });
      return count;
    });
  }
  return affected;
}

export async function retireCourse(req, res) {
  const key = courseCode(req.params.code);
  if (typeof req.body?.revision !== "string")
    throw new AppError(400, "Preview this retirement first");
  if (retiring.has(key)) throw conflict();
  retiring.add(key);
  try {
    const {
      course,
      folders,
      code,
      filter,
      keep,
      exclusive,
      shared,
      remove,
      batches,
      impact,
    } = await plan(key);
    if (impact.revision !== req.body.revision) throw conflict();
    const op = operation(person(req.admin), "Course retirement", code, {
      batch: true,
      bulk: true,
      courses: [code],
    });
    await atomic(async (session) => {
      if (
        !(await Course.exists({
          _id: course._id,
          code: course.code,
          children: course.children,
        }).session(session))
      )
        throw conflict();
      if (await reserveCode(code, course._id, session))
        await record(session, op, { fields: { reserved: code } });
    });
    for (const file of remove) await removeFile(file, undefined, op);
    await atomic(async (session) => {
      const deletedFiles = new Set(remove.map(idOf));
      const current = await FolderModel.find({
        _id: { $in: folders.map(idOf) },
      })
        .select("courses children")
        .session(session)
        .lean();
      const prior = new Map(folders.map((f) => [idOf(f), f]));
      if (
        current.length !== folders.length ||
        current.some((f) => {
          const old = prior.get(idOf(f));
          return (
            String(f.courses) !== String(old.courses) ||
            String(f.children) !==
              String(old.children.filter((id) => !deletedFiles.has(String(id))))
          );
        })
      )
        throw conflict();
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
      if (dropped.deletedCount + keep.length !== batches.length)
        throw conflict();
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
      await record(session, op, {
        fields: { course: "Retired" },
        counts: {
          preserved: impact.preserved,
          folders: deleted.deletedCount,
          shared: shared.length,
          reassigned: keep.length,
          dropped: dropped.deletedCount,
        },
      });
    });
    const affectedUsers = await removeReferences(filter, op);
    await finish(op);
    res.status(remove.length ? 202 : 200).json({
      affectedUsers,
      cleanupPending: remove.length,
      preserved: impact.preserved,
    });
  } finally {
    retiring.delete(key);
  }
}
