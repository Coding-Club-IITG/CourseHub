import { FileModel, FolderModel } from "../course/course.model.js";
import { coursesForTarget } from "../course/membership.js";
import AppError from "../../utils/app-error.js";

// Only return direct children
export async function childrenOf({ childType, children }) {
  const folders = childType === "Folder";
  const rows = folders
    ? await FolderModel.aggregate([
        { $match: { _id: { $in: children } } },
        {
          $project: {
            name: 1,
            childType: 1,
            childCount: { $size: "$children" },
          },
        },
      ])
    : await FileModel.find({ _id: { $in: children } })
        .select("name size contributor isVerified")
        .lean();
  const byId = new Map(rows.map((row) => [String(row._id), row]));
  return children.map((id) => {
    const row = byId.get(String(id));
    if (!row || (folders && !["File", "Folder"].includes(row.childType)))
      throw new AppError(409, "Incomplete course tree");
    return { ...row, type: folders ? "folder" : "file" };
  });
}

export async function openFolder(code, id, after) {
  if (typeof id !== "string" || !/^[a-f0-9]{24}$/i.test(id))
    throw new AppError(400, "Invalid folder");
  const [folder, codes] = await Promise.all([
    FolderModel.findById(id).select("childType children").lean(),
    coursesForTarget(id),
  ]);
  if (!folder || !codes.has(code)) throw new AppError(404, "Folder not found");
  // Preserve the order chosen by the folder, including across pages.
  let start = 0;
  if (after !== undefined) {
    if (typeof after !== "string" || !/^[a-f0-9]{24}$/.test(after))
      throw new AppError(400, "Invalid folder cursor");
    start = folder.children.findIndex((child) => String(child) === after) + 1;
    if (!start)
      throw new AppError(409, "Folder changed. Reopen it to refresh.");
  }
  const ids = folder.children.slice(start, start + 100);
  const children = await childrenOf({
    childType: folder.childType,
    children: ids,
  });
  const next =
    start + ids.length < folder.children.length ? String(ids.at(-1)) : null;
  return { children, next };
}
