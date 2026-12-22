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

// Every folder on the path to the root must include the course code
function reachableCodes(
  { courses, parents, roots, _id, name },
  paths,
  locations,
) {
  const allowed = new Set();
  if (locations)
    parents.sort((a, b) => String(a._id).localeCompare(String(b._id)));
  for (const root of roots) {
    const code = normalizeCourseCode(root.code);
    if (!belongsToCourse({ courses }, code)) continue;
    const reachable = new Set([String(_id)]);
    const byChild = new Map();
    const labels = (paths || locations) && new Map([[String(_id), [name]]]);
    for (const parent of parents) {
      if (!belongsToCourse(parent, code)) continue;
      for (const child of parent.children) {
        const key = String(child);
        if (!byChild.has(key)) byChild.set(key, []);
        byChild.get(key).push(parent);
      }
    }
    for (const id of reachable) {
      for (const parent of byChild.get(id) || []) {
        const key = String(parent._id);
        if (reachable.has(key)) continue;
        reachable.add(key);
        labels?.set(key, [parent.name, ...labels.get(id)]);
      }
    }
    for (const id of root.children) {
      if (!reachable.has(String(id))) continue;
      allowed.add(code);
      if (!labels) break;
      const path = labels.get(String(id));
      paths?.add(path.join(" / "));
      locations?.push({ code, folderId: String(_id), path });
    }
  }
  return allowed;
}

// Check access in one query per batch by walking up to the course roots
export async function targetCourses(
  ids,
  { files = false, paths, locations, session = null } = {},
) {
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
        ...((paths || locations) && { name: 1 }),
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
        ...((paths || locations) && { name: 1 }),
        targets: 1,
        "parents._id": 1,
        ...((paths || locations) && { "parents.name": 1 }),
        "parents.children": 1,
        "parents.courses": 1,
        roots: 1,
      },
    },
  ]).session(session);
  for (const hit of hits) {
    const routes = locations && [];
    const codes = reachableCodes(hit, paths, routes);
    for (const target of hit.targets) {
      const key = String(target);
      if (!result.has(key)) result.set(key, new Set());
      for (const code of codes) result.get(key).add(code);
      if (routes?.length) {
        if (!locations.has(key)) locations.set(key, []);
        locations.get(key).push(...routes);
      }
    }
  }
  return result;
}

export async function coursesForTarget(id, options) {
  const key = String(id).toLowerCase();
  return (await targetCourses([key], options)).get(key) || new Set();
}
