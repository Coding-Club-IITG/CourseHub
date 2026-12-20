import { atomic, operation, record } from "../operations/record.js";
import { folderName } from "../../utils/content-fields.js";
import AppError from "../../utils/app-error.js";
import CourseModel, { FolderModel } from "../course/course.model.js";
import { buildYear } from "../course/course.service.js";
import {
  normalizeCourseCode,
  getCourseCodeCaseInsensitiveRegex,
} from "../../utils/course.js";

const editing = new Set();
const conflict = () =>
  new AppError(409, "Folder changed. Refresh and try again.");

// Reject overlapping edits under the same parent
async function editSiblings(parents, name, except, apply) {
  const keys = parents.map((parent) => String(parent._id));
  if (!keys.length || keys.some((key) => editing.has(key))) throw conflict();
  keys.forEach((key) => editing.add(key));
  try {
    const ids = new Set();
    for (const parent of parents) {
      const children = parent.children.map(String);
      if (
        children.includes(String(parent._id)) ||
        new Set(children).size !== children.length
      )
        throw conflict();
      for (const id of children) ids.add(id);
    }
    const siblings = ids.size
      ? await FolderModel.find({ _id: { $in: [...ids] } })
          .select("name")
          .lean()
      : [];
    if (ids.size !== siblings.length) throw conflict();
    if (
      siblings.some(
        (item) =>
          String(item._id) !== except &&
          folderName(item.name).toLowerCase() === name.toLowerCase(),
      )
    )
      throw new AppError(409, "A folder with this name already exists");
    return await apply();
  } finally {
    keys.forEach((key) => editing.delete(key));
  }
}

function snapshot(parent) {
  return {
    _id: parent._id,
    children: parent.children,
    __v: parent.__v ?? { $exists: false },
  };
}

async function attach(Model, parent, nodes, actor, paths) {
  const root = nodes.at(-1);
  return editSiblings([parent], root.name, null, () =>
    atomic(async (session) => {
      await FolderModel.insertMany(nodes, { session });
      const result = await Model.updateOne(
        snapshot(parent),
        {
          $push: { children: root._id },
          $inc: { __v: 1 },
        },
        { session },
      );
      if (!result.matchedCount) throw conflict();
      const action = Model === CourseModel ? "Year created" : "Folder created";
      await record(
        session,
        operation(actor, action, root.name, {
          targetId: root._id,
          courses: root.courses,
          paths,
          names: [root.name],
        }),
        { counts: { folders: nodes.length } },
      );
      return root;
    }),
  );
}

export async function addFolder(
  { name, parentFolder, childType },
  courses,
  actor,
  paths,
) {
  if (!["Folder", "File"].includes(childType))
    throw new AppError(400, "Invalid child type");
  const parent = await FolderModel.findOne({
    _id: parentFolder,
    childType: "Folder",
  }).lean();
  if (!parent) throw conflict();
  return attach(
    FolderModel,
    parent,
    [
      new FolderModel({
        name: folderName(name),
        courses: [...courses],
        childType,
      }),
    ],
    actor,
    paths,
  );
}

export async function addYear({ course, name }, actor) {
  if (typeof name !== "string" || !/^\d{4}$/.test(name))
    throw new AppError(400, "Enter a four-digit year");
  const code = normalizeCourseCode(course);
  const parent = await CourseModel.findOne({
    code: getCourseCodeCaseInsensitiveRegex(code),
  }).lean();
  if (!parent) throw new AppError(404, "Course not found");
  return attach(CourseModel, parent, buildYear(name, code), actor);
}

export async function changeFolderName(
  { folderId, newName },
  courses,
  actor,
  paths,
) {
  const name = folderName(newName);
  const parents = await FolderModel.find({
    childType: "Folder",
    children: folderId,
  }).lean();
  return editSiblings(parents, name, folderId.toLowerCase(), () =>
    atomic(async (session) => {
      for (const parent of parents) {
        const result = await FolderModel.updateOne(
          snapshot(parent),
          {
            $inc: { __v: 1 },
          },
          { session },
        );
        if (!result.matchedCount) throw conflict();
      }
      const before = await FolderModel.findById(folderId)
        .select("name")
        .session(session)
        .lean();
      if (!before) throw conflict();
      const folder = await FolderModel.findByIdAndUpdate(
        folderId,
        { $set: { name }, $inc: { __v: 1 } },
        { session, returnDocument: "after", runValidators: true },
      );
      if (!folder) throw conflict();
      if (before.name !== name)
        await record(
          session,
          operation(actor, "Folder renamed", name, {
            courses: [...courses],
            targetId: folderId,
            paths,
            names: [before.name, name],
          }),
          { fields: { previous: before.name, current: name } },
        );
      return folder;
    }),
  );
}
