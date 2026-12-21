import { operation, person, record } from "../operations/record.js";
import { contributor } from "../contribution/review.js";
import { rejectionReason } from "../contribution/feedback.js";
import { createHash } from "node:crypto";
import AppError from "../../utils/app-error.js";
import CourseModel, { FolderModel, FileModel } from "../course/course.model.js";
import { coursesForTarget, targetCourses } from "../course/membership.js";
import { overlaps } from "../course/entitlement.js";
import { commitRemoval, removalFields, removeFiles } from "../file/removal.js";
import { readBranch } from "./branch.js";

async function plan(req, session = null) {
  const { id, type } = req.params;
  if (!["folder", "file"].includes(type) || !/^[a-f0-9]{24}$/i.test(id))
    throw new AppError(400, "Invalid deletion target");

  const file = type === "file";
  // A BR can delete a shared item through any course they manage
  const paths = new Set();
  const courses = await coursesForTarget(id, { files: file, paths, session });
  if (!req.admin && !overlaps(req.managedCourses, courses))
    throw new AppError(403, "Deletion not permitted");

  const branch = file
    ? { ids: [], folders: [], files: [id] }
    : await readBranch(id, session);
  const { ids, folders, files } = branch;
  const records = files.length
    ? await FileModel.find({ _id: { $in: files } })
        .session(session)
        .select(removalFields)
        .sort({ _id: 1 })
        .lean()
    : [];
  const parents = await FolderModel.find({
    _id: { $nin: ids },
    $or: [
      { childType: "Folder", children: { $in: ids } },
      { childType: "File", children: { $in: files } },
    ],
  })
    .session(session)
    .select("courses children")
    .sort({ _id: 1 })
    .lean();
  const roots = ids.length
    ? await CourseModel.find({ children: { $in: ids } })
        .session(session)
        .select("code children")
        .sort({ _id: 1 })
        .lean()
    : [];
  if (records.length !== files.length)
    throw new AppError(409, "File list changed. Review the item again.");
  // Check for links from outside the selected folder
  if (!file) {
    const links = await targetCourses(
      parents.map((p) => p._id),
      { session },
    );
    for (const codes of links.values())
      for (const code of codes) courses.add(code);
    for (const root of roots) courses.add(root.code);
  }
  const affected = [...courses].sort();
  const revision = createHash("sha256")
    .update(
      JSON.stringify({ type, id, folders, records, parents, roots, affected }),
    )
    .digest("base64url");
  return {
    ids,
    folders,
    records,
    paths,
    impact: {
      revision,
      courses: affected,
      folders: ids.length,
      files: files.length,
    },
  };
}

export async function previewDeletion(req, res) {
  const { impact } = await plan(req);
  return res.set("Cache-Control", "private, no-store").json(impact);
}

export async function deleteNode(req, res) {
  const revision = req.body?.revision;
  if (typeof revision !== "string")
    throw new AppError(400, "Review the deletion first");
  const impact = await commitRemoval(async (session) => {
    const { ids, folders, records, paths, impact } = await plan(req, session);
    if (revision !== impact.revision)
      throw new AppError(409, "Item changed. Review the deletion again.");

    const pending = req.params.type === "file" && !records[0].isVerified;
    if (
      req.body?.pendingName !== undefined &&
      (!pending || req.body.pendingName !== records[0].name)
    )
      throw new AppError(409, "Review the pending file again.");
    const reason = pending ? rejectionReason(req.body?.reason) : undefined;
    const folder = ids.length > 0;
    const actor = req.admin ? person(req.admin) : person(req.user, "BR");
    const op = operation(
      actor,
      folder ? "Folder deleted" : pending ? "File rejected" : "File deleted",
      folders[0]?.name,
      {
        paths,
        bulk: folder,
        single: !folder,
        courses: impact.courses,
        targetId: req.params.id,
        names: [folders[0]?.name],
        affected: folder
          ? undefined
          : await contributor([req.params.id], session),
      },
    );
    await removeFiles(records, op, session, reason);
    if (folder) {
      const pull = { $pull: { children: { $in: ids } } };
      await CourseModel.updateMany({ children: { $in: ids } }, pull, {
        session,
      });
      await FolderModel.updateMany(
        { childType: "Folder", children: { $in: ids } },
        pull,
        { session },
      );
      const removed = await FolderModel.deleteMany(
        { _id: { $in: ids } },
        { session },
      );
      if (removed.deletedCount !== ids.length)
        throw new AppError(409, "Folder changed. Review the item again.");
      await record(session, op, {
        counts: { folders: removed.deletedCount, removed: records.length },
      });
    }
    return impact;
  });
  return res.status(impact.files ? 202 : 200).json({
    success: true,
    cleanupPending: impact.files,
    courses: impact.courses,
  });
}
