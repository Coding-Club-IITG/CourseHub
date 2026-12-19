import { rejectionReason } from "../contribution/feedback.js";
import { createHash } from "node:crypto";
import AppError from "../../utils/app-error.js";
import CourseModel, { FolderModel, FileModel } from "../course/course.model.js";
import { coursesForTarget, targetCourses } from "../course/membership.js";
import { overlaps } from "../course/entitlement.js";
import { removeFile } from "../file/removal.js";
import { readBranch } from "./branch.js";

async function plan(req) {
  const { id, type } = req.params;
  if (!["folder", "file"].includes(type) || !/^[a-f0-9]{24}$/i.test(id))
    throw new AppError(400, "Invalid deletion target");

  const file = type === "file";
  // A BR can delete a shared item through any course they manage
  const courses = await coursesForTarget(id, { files: file });
  if (!req.admin && !overlaps(req.managedCourses, courses))
    throw new AppError(403, "Deletion not permitted");

  const branch = file
    ? { ids: [], folders: [], files: [id] }
    : await readBranch(id);
  const { ids, folders, files } = branch;
  const [records, parents, roots] = await Promise.all([
    files.length
      ? FileModel.find({ _id: { $in: files } })
          .select("fileId name isVerified")
          .sort({ _id: 1 })
          .lean()
      : [],
    FolderModel.find({
      _id: { $nin: ids },
      $or: [
        { childType: "Folder", children: { $in: ids } },
        { childType: "File", children: { $in: files } },
      ],
    })
      .select("courses children")
      .sort({ _id: 1 })
      .lean(),
    ids.length
      ? CourseModel.find({ children: { $in: ids } })
          .select("code children")
          .sort({ _id: 1 })
          .lean()
      : [],
  ]);
  if (records.length !== files.length)
    throw new AppError(409, "File list changed. Review the item again.");
  // Check for links from outside the selected folder
  if (!file) {
    const links = await targetCourses(parents.map((p) => p._id));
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
    records,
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

const deleting = new Set();

export async function deleteNode(req, res) {
  const revision = req.body?.revision;
  if (typeof revision !== "string")
    throw new AppError(400, "Review the deletion first");
  // Check for new links or files since the preview
  const { ids, records, impact } = await plan(req);
  const keys = [...ids, ...records.map((record) => String(record._id))];
  if (revision !== impact.revision || keys.some((id) => deleting.has(id)))
    throw new AppError(409, "Item changed. Review the deletion again.");

  const pending = req.params.type === "file" && !records[0].isVerified;
  if (
    req.body?.pendingName !== undefined &&
    (!pending || req.body.pendingName !== records[0].name)
  )
    throw new AppError(409, "Review the pending file again.");
  const reason = pending ? rejectionReason(req.body?.reason) : undefined;
  for (const key of keys) deleting.add(key);
  try {
    for (let i = 0; i < records.length; i += 5) {
      const results = await Promise.allSettled(
        records.slice(i, i + 5).map((file) => removeFile(file, reason)),
      );
      const failed = results.find((item) => item.status === "rejected");
      if (failed) throw failed.reason;
    }
    if (ids.length) {
      const pull = { $pull: { children: { $in: ids } } };
      await Promise.all([
        CourseModel.updateMany({ children: { $in: ids } }, pull),
        FolderModel.updateMany(
          { childType: "Folder", children: { $in: ids } },
          pull,
        ),
      ]);
      await FolderModel.deleteMany({ _id: { $in: ids } });
    }
    return res.status(records.length ? 202 : 200).json({
      success: true,
      cleanupPending: records.length,
      courses: impact.courses,
    });
  } finally {
    for (const key of keys) deleting.delete(key);
  }
}
