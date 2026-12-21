import { beforeId, pageSize, sendPage } from "../../utils/cursor.js";
import { atomic, operation, person, record } from "../operations/record.js";
import { visibleFilename } from "../../../ui/visible-filename.mjs";
import { filterPending } from "./visibility.js";
import { FileModel } from "../course/course.model.js";
import { renamedFile } from "../../utils/file-name.js";
import AppError from "../../utils/app-error.js";
import { publish, contributor } from "../contribution/review.js";

export async function verifyFile(req, res, next) {
  try {
    const id = req.params.id;
    const op = operation(person(req.user, "BR"), "File approved", "", {
      single: true,
      paths: req.targetPaths,
      targetId: id,
      courses: [...req.targetCourses],
      affected: await contributor([id]),
    });
    await publish(id, req.body?.name, op);
    res.json({
      message: "File verified successfully",
      courses: [...req.targetCourses],
    });
  } catch (error) {
    next(error);
  }
}

export const getAllFiles = async (req, res, next) => {
  try {
    const visible = [];
    let before = req.query.before;
    while (visible.length <= pageSize) {
      const rows = await FileModel.find(beforeId(before))
        .select("name size contributor isVerified")
        .sort({ _id: -1 })
        .limit(pageSize + 1)
        .lean();
      const group = { childType: "File", children: rows };
      await filterPending([group], req.user);
      visible.push(...group.children);
      if (rows.length <= pageSize) break;
      before = String(rows.at(-1)._id);
    }
    sendPage(res, visible);
  } catch (error) {
    next(error);
  }
};

export const renameFile = async (req, res, next) => {
  try {
    const [file, affected] = await Promise.all([
      FileModel.findById(req.params.id).select("name contributor").lean(),
      contributor([req.params.id]),
    ]);
    if (!file) throw new AppError(404, "File not found");
    const name = renamedFile(file, req.body?.newName);
    await atomic(async (session) => {
      const result = await FileModel.updateOne(
        { _id: file._id, name: file.name },
        { $set: { name } },
        { session },
      );
      if (!result.matchedCount)
        throw new AppError(409, "File changed. Refresh and retry.");
      if (result.modifiedCount) {
        const previous = visibleFilename(file),
          current = visibleFilename({ ...file, name });
        await record(
          session,
          operation(person(req.user, "BR"), "File renamed", current, {
            targetId: file._id,
            affected,
            paths: req.targetPaths,
            courses: [...req.targetCourses],
            names: [previous, current],
          }),
          { fields: { previous, current } },
        );
      }
    });
    res.json({
      message: "File renamed successfully",
      file: { _id: file._id, name, courses: [...req.targetCourses] },
    });
  } catch (error) {
    next(error);
  }
};
