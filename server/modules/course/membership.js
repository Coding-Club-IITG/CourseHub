import { Types } from "mongoose";
import CourseModel, { FolderModel } from "./course.model.js";
import { normalizeCourseCode } from "../../utils/course.js";

export function belongsToCourse(folder, code) {
  return (
    !!code &&
    Array.isArray(folder?.courses) &&
    folder.courses.some((entry) => normalizeCourseCode(entry) === code)
  );
}

// Propagate only along actual edges. A matching code in a disconnected
// ancestor, sibling, or the target alone is insufficient.
function reachableCodes({ courses, parents, roots, _id }) {
  const allowed = new Set();
  for (const root of roots) {
    const code = normalizeCourseCode(root.code);
    if (!belongsToCourse({ courses }, code)) continue;
    const reachable = new Set([String(_id)]);
    const byChild = new Map();
    for (const parent of parents) {
      if (!belongsToCourse(parent, code)) continue;
      for (const child of parent.children) {
        const key = String(child);
        if (!byChild.has(key)) byChild.set(key, []);
        byChild.get(key).push(String(parent._id));
      }
    }
    for (const id of reachable) {
      for (const parent of byChild.get(id) || []) reachable.add(parent);
    }
    if (root.children.some((id) => reachable.has(String(id))))
      allowed.add(code);
  }
  return allowed;
}

// Start at the requested folders or file containers and walk toward roots.
// One aggregate per group of targets. No course population or provider reads.
export async function targetCourses(ids, { files = false } = {}) {
  const targets = [...new Set(ids.map(String))]
    .filter((id) => /^[0-9a-f]{24}$/i.test(id))
    .map((id) => new Types.ObjectId(id));
  const result = new Map();
  if (!targets.length) return result;
  const hits = await FolderModel.aggregate([
    {
      $match: files
        ? { childType: "File", children: { $in: targets } }
        : { _id: { $in: targets } },
    },
    {
      $project: {
        courses: 1,
        targets: files
          ? { $setIntersection: ["$children", targets] }
          : ["$_id"],
      },
    },
    {
      $graphLookup: {
        from: FolderModel.collection.name,
        startWith: "$_id",
        connectFromField: "_id",
        connectToField: "children",
        restrictSearchWithMatch: { childType: "Folder" },
        as: "parents",
      },
    },
    { $set: { candidates: { $concatArrays: [["$_id"], "$parents._id"] } } },
    {
      $lookup: {
        from: CourseModel.collection.name,
        localField: "candidates",
        foreignField: "children",
        pipeline: [{ $project: { code: 1, children: 1 } }],
        as: "roots",
      },
    },
    {
      $project: {
        courses: 1,
        targets: 1,
        "parents._id": 1,
        "parents.children": 1,
        "parents.courses": 1,
        roots: 1,
      },
    },
  ]);
  for (const hit of hits) {
    const codes = reachableCodes(hit);
    for (const target of hit.targets) {
      const key = String(target);
      if (!result.has(key)) result.set(key, new Set());
      for (const code of codes) result.get(key).add(code);
    }
  }
  return result;
}

export async function coursesForTarget(id, options) {
  const key = String(id).toLowerCase();
  return (await targetCourses([key], options)).get(key) || new Set();
}
