import Contribution from "./contribution.model.js";
import { FileModel } from "../course/course.model.js";
import { reviewableFiles } from "../file/visibility.js";
import AppError from "../../utils/app-error.js";

const pageSize = 40;

// Scan keys first. Resolve the actual shared paths for BRs before fetching
// names. A cursor is an exclusive bound and never grants access.
export async function reviewPage(req) {
  const windowSize = req.admin ? pageSize + 1 : 1024;
  let before = req.query.before;
  if (
    before !== undefined &&
    (typeof before !== "string" || !/^[a-f0-9]{24}$/.test(before))
  )
    throw new AppError(400, "Invalid review cursor");
  const groups = new Map();
  let last = null,
    count = 0;
  if (!req.admin && !req.managedCourses?.size) return { items: [], next: null };
  while (true) {
    const keys = await FileModel.find({
      isVerified: { $in: [false, null] },
      ...(before ? { _id: { $lt: before } } : {}),
    })
      .sort({ _id: -1 })
      .select("_id")
      .limit(windowSize)
      .lean();
    if (!keys.length) break;
    const ids = keys.map((r) => r._id);
    const accepted = req.admin
      ? null
      : await reviewableFiles(ids, req.managedCourses);
    const candidates = accepted
      ? ids.filter((id) => accepted.has(String(id)))
      : ids;
    // A key window may span many unrelated courses. Hydrate at most
    // a page plus a lookahead, preserving key order across shared paths.
    for (let offset = 0; offset < candidates.length; offset += pageSize + 1) {
      const allowed = candidates.slice(offset, offset + pageSize + 1);
      const rows = await Contribution.find({ files: { $in: allowed } })
        .select("courseCode parentFolder updatedAt files")
        .lean();
      const map = new Map();
      for (const { files, ...row } of rows)
        for (const id of files) map.set(String(id), row);
      const files = await FileModel.find({
        _id: { $in: allowed },
        isVerified: { $ne: true },
      })
        .select("name isVerified size contributor")
        .sort({ _id: -1 })
        .lean();
      for (const file of files) {
        const row = map.get(String(file._id));
        if (!row) continue;
        if (count === pageSize)
          return { items: [...groups.values()], next: last };
        const key = String(row._id);
        if (!groups.has(key))
          groups.set(key, { ...row, files: [], pageOnly: true });
        groups.get(key).files.push(file);
        count++;
        last = String(file._id);
      }
    }
    if (keys.length < windowSize) break;
    before = String(ids.at(-1));
  }
  return { items: [...groups.values()], next: null };
}
