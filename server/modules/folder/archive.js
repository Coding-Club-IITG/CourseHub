import { coursesForTarget, belongsToCourse } from "../course/membership.js";
import { courseCode } from "../../utils/content-fields.js";
import { FileModel } from "../course/course.model.js";
import { readBranch } from "./branch.js";
import AppError from "../../utils/app-error.js";

export async function archiveManifest(req, res) {
  const { folderId } = req.params;
  const code = courseCode(req.query.courseCode);
  if (!/^[a-f0-9]{24}$/i.test(folderId)) return res.sendStatus(400);
  if (!(await coursesForTarget(folderId)).has(code)) return res.sendStatus(404);

  const { folders, files } = await readBranch(folderId);
  const byId = new Map(folders.map((f) => [String(f._id), f]));
  const approved = await FileModel.find({
    _id: { $in: files },
    isVerified: true,
  })
    .select("name contributor size")
    .lean();
  const docs = new Map(approved.map((f) => [String(f._id), f]));
  const entries = [];
  const queue = [{ id: folderId, path: [] }];
  for (const { id, path } of queue) {
    const folder = byId.get(id);
    if (!belongsToCourse(folder, code)) continue;
    for (const child of folder.children) {
      const key = String(child);
      if (folder.childType === "Folder") {
        if (path.length >= 64)
          throw new AppError(413, "Download a smaller subfolder");
        queue.push({ id: key, path: [...path, byId.get(key).name] });
      } else {
        const file = docs.get(key);
        if (file) entries.push({ path, file });
        if (entries.length > 2000)
          throw new AppError(413, "Download a smaller subfolder");
      }
    }
  }
  return res.set("Cache-Control", "private, no-store").json({ entries });
}
