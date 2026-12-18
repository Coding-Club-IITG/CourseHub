import { Types } from "mongoose";
import Contribution from "../contribution/contribution.model.js";
import { registeredBR } from "../br/registry.js";
import { overlaps, registeredCourses } from "../course/entitlement.js";
import { targetCourses } from "../course/membership.js";

export async function reviewableFiles(ids, managed) {
  if (!ids.length || !managed.size) return new Set();
  const paths = await targetCourses(ids, { files: true });
  const allowed = new Set();
  for (const [file, courses] of paths) {
    if (overlaps(managed, courses)) allowed.add(file);
  }
  return allowed;
}

async function authoredFiles(user, ids) {
  const batches = await Contribution.find({
    uploadedBy: String(user._id),
    files: { $in: ids },
  })
    .select("files")
    .lean();
  return new Set(batches.flatMap((batch) => batch.files.map(String)));
}

async function pendingAccess(user, ids) {
  if (!ids.length || !user) return new Set();
  const [own, br] = await Promise.all([
    authoredFiles(user, ids),
    registeredBR(user.email),
  ]);
  if (br) {
    const managed = await registeredCourses([user.rollNumber]);
    const reviewable = await reviewableFiles(ids, managed);
    for (const id of reviewable) own.add(id);
  }
  return own;
}

export async function canSeeFile(user, file) {
  if (!file) return false;
  if (file.isVerified === true) return !!user;
  const ids = await pendingAccess(user, [file._id]);
  return ids.has(String(file._id));
}

// One collection of pending IDs across the loaded window, before computing
// display totals. The all-approved path performs no authority queries here.
export async function filterPending(folders, user) {
  const ids = [];
  const affected = [];
  const collect = (folder) => {
    if (!folder?.childType || !Array.isArray(folder.children)) return;
    if (folder.childType === "Folder") return folder.children.forEach(collect);
    const start = ids.length;
    for (const file of folder.children) {
      if (
        file &&
        file.isVerified !== true &&
        file._id &&
        !(file instanceof Types.ObjectId)
      )
        ids.push(file._id);
    }
    if (ids.length !== start) affected.push(folder);
  };
  folders.forEach(collect);
  if (!ids.length) return;
  const allowed = await pendingAccess(user, ids);
  for (const folder of affected) {
    folder.children = folder.children.filter(
      (file) => file?.isVerified === true || allowed.has(String(file?._id)),
    );
  }
}
