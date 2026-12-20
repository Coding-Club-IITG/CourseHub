import { atomic, operation, person, record } from "../operations/record.js";
import { contributor } from "../contribution/review.js";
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
  const paths = new Set();
  const courses = await coursesForTarget(id, { files: file, paths });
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

const deleting = new Set();

export async function deleteNode(req, res) {
  const revision = req.body?.revision;
  if (typeof revision !== "string")
    throw new AppError(400, "Review the deletion first");
  // Check for new links or files since the preview
  const { ids, folders, records, paths, impact } = await plan(req);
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
  const folder = ids.length > 0;
  const actor = req.admin ? person(req.admin) : person(req.user, "BR");
  const op = operation(
    actor,
    folder ? "Folder deleted" : pending ? "File rejected" : "File deleted",
    folders[0]?.name,
    {
      paths,
      batch: folder,
      bulk: folder,
      single: !folder,
      courses: impact.courses,
      targetId: req.params.id,
      names: [folders[0]?.name],
      affected: folder ? undefined : await contributor([req.params.id]),
    },
  );
  for (const key of keys) deleting.add(key);
  try {
    for (let i = 0; i < records.length; i += 5) {
      const results = await Promise.allSettled(
        records.slice(i, i + 5).map((file) => removeFile(file, reason, op)),
      );
      const failed = results.find((item) => item.status === "rejected");
      if (failed) throw failed.reason;
    }
    if (ids.length) {
      const pull = { $pull: { children: { $in: ids } } };
      await atomic(async (session) => {
        const current = await FolderModel.find({ _id: { $in: ids } })
          .session(session)
          .select("courses childType children name")
          .lean();
        const before = new Map(folders.map((f) => [String(f._id), f]));
        if (
          current.length !== ids.length ||
          current.some((f) => {
            const old = before.get(String(f._id));
            return (
              f.name !== old.name ||
              f.childType !== old.childType ||
              String(f.courses) !== String(old.courses) ||
              (f.childType === "File"
                ? f.children.length
                : String(f.children) !== String(old.children))
            );
          })
        )
          throw new AppError(409, "Folder changed. Review the item again.");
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
        await record(
          session,
          { ...op, batch: false },
          { counts: { folders: removed.deletedCount } },
        );
      });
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
