import { visibleFilename } from "../../../ui/visible-filename.mjs";
import AppError from "../../utils/app-error.js";
import { coursePattern } from "../../utils/content-fields.js";
import {
  getCourseCodeCaseInsensitiveRegex,
  normalizeCourseCode,
} from "../../utils/course.js";
import Course, { FileModel } from "../course/course.model.js";
import { targetCourses } from "../course/membership.js";
import { objectId, requireInput } from "../help/input.js";
import { atomic } from "../operations/record.js";
import User from "./user.model.js";

const limit = 100;
const unavailable = (id) => ({ id, unavailable: true });

function snapshot(user) {
  return {
    ids: (user.favouriteFileIds ?? []).map(String),
    revision: user.favouritesRevision ?? 0,
  };
}

// A shared file can survive the removal of its original course
async function fileLocations(ids, session) {
  const locations = new Map();
  const codes = new Set();
  for (let i = 0; i < ids.length; i += 25) {
    const courses = await targetCourses(ids.slice(i, i + 25), {
      files: true,
      locations,
      session,
    });
    for (const group of courses.values())
      for (const code of group) if (coursePattern.test(code)) codes.add(code);
  }
  if (!codes.size) return new Map();

  // Browse resolves by code, so skip ambiguous roots
  const courses = await Course.find({
    code: { $in: [...codes].map(getCourseCodeCaseInsensitiveRegex) },
  })
    .select("code")
    .session(session)
    .lean();
  const counts = new Map();
  for (const course of courses) {
    const code = normalizeCourseCode(course.code);
    counts.set(code, (counts.get(code) ?? 0) + 1);
  }
  const result = new Map();
  for (const [id, choices] of locations) {
    choices.sort(
      (a, b) =>
        a.code.localeCompare(b.code) || a.folderId.localeCompare(b.folderId),
    );
    const choice = choices.find(({ code }) => counts.get(code) === 1);
    if (choice) result.set(id, choice);
  }
  return result;
}

export async function favouriteFiles(ids, session = null) {
  if (!ids.length) return [];
  const files = await FileModel.find({ _id: { $in: ids }, isVerified: true })
    .select("fileId name size contributor")
    .session(session)
    .lean();
  const drives = files.map((file) => file.fileId).filter(Boolean);
  if (!drives.length) return ids.map(unavailable);
  const duplicates = await FileModel.aggregate([
    { $match: { fileId: { $in: drives } } },
    { $group: { _id: "$fileId", count: { $sum: 1 } } },
    { $match: { count: { $gt: 1 } } },
  ]).session(session);
  const ambiguous = new Set(duplicates.map((row) => row._id));
  const approved = new Map();
  for (const file of files)
    if (file.fileId && !ambiguous.has(file.fileId))
      approved.set(String(file._id), file);
  const locations = await fileLocations([...approved.keys()], session);
  return ids.map((id) => {
    const file = approved.get(id);
    const location = locations.get(id);
    if (!file || !location) return unavailable(id);
    return { id, name: visibleFilename(file), size: file.size, ...location };
  });
}

export async function listFavourites(req, res) {
  const { ids, revision } = snapshot(req.user);
  res.json({ revision, items: await favouriteFiles(ids.reverse()) });
}

export async function changeFavourite(req, res) {
  const add = req.method === "POST";
  const id = add ? req.body?.id : req.params.id;
  requireInput(objectId(id) && (!add || Object.keys(req.body).length === 1));

  const state = await atomic(async (session) => {
    const user = await User.findOne({ _id: req.user._id, disabledAt: null })
      .select("favouriteFileIds favouritesRevision")
      .session(session)
      .lean();
    if (!user) throw new AppError(401, "Sign in to continue");
    const { ids, revision } = snapshot(user);
    const index = ids.indexOf(id);
    if ((add && index >= 0) || (!add && index < 0)) return { ids, revision };
    if (add) {
      if (ids.length >= limit)
        throw new AppError(
          409,
          "You can save up to 100 files. Remove one to add another.",
        );
      const [file] = await favouriteFiles([id], session);
      if (file.unavailable) throw new AppError(404, "File unavailable");
      ids.push(id);
    } else {
      ids.splice(index, 1);
    }
    await User.updateOne(
      { _id: user._id },
      { $set: { favouriteFileIds: ids }, $inc: { favouritesRevision: 1 } },
      { session },
    );
    return { ids, revision: revision + 1 };
  });
  res.json(state);
}
