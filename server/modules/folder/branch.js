import { FolderModel } from "../course/course.model.js";
import AppError from "../../utils/app-error.js";

// Only structural writes need the complete branch. Browse uses a bounded
// populated window, and individual permissions start from the target.
export async function readBranch(root) {
  const folders = [];
  const ids = new Set();
  const files = new Set();
  let level = [root];
  while (level.length) {
    for (const id of level) {
      if (ids.has(String(id)))
        throw new AppError(409, "Repeated folder in branch");
      ids.add(String(id));
    }
    const rows = await FolderModel.find({ _id: { $in: level } })
      .select("courses childType children name")
      .sort({ _id: 1 })
      .lean();
    if (rows.length !== level.length)
      throw new AppError(409, "Incomplete folder tree");
    level = [];
    for (const row of rows) {
      folders.push(row);
      if (row.childType === "Folder") level.push(...row.children);
      else if (row.childType === "File") {
        for (const id of row.children) files.add(String(id));
      } else throw new AppError(409, "Unknown folder type");
    }
  }
  return { folders, ids: [...ids], files: [...files] };
}
