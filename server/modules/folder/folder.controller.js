import { person } from "../operations/record.js";
import { addFolder, changeFolderName } from "./edits.js";
import { filterPending } from "../file/visibility.js";
import { belongsToCourse, coursesForTarget } from "../course/membership.js";
import { FolderModel } from "../course/course.model.js";
import { normalizeCourseCode } from "../../utils/course.js";
import {
  browseChildren,
  folderFields,
  computePopulatedFolderSubtreeCount,
} from "../../utils/folder.js";

async function createFolder(req, res) {
  return res.json(
    await addFolder(
      req.body,
      req.targetCourses,
      person(req.user, "BR"),
      req.targetPaths,
    ),
  );
}

async function getFolderContent(req, res) {
  const { folderId } = req.params;
  const courseCode =
    typeof req.query.courseCode === "string"
      ? normalizeCourseCode(req.query.courseCode)
      : "";
  if (!courseCode || !/^[a-f0-9]{24}$/i.test(folderId))
    return res.sendStatus(400);
  try {
    const codes = await coursesForTarget(folderId);
    if (!codes.has(courseCode)) return res.sendStatus(404);
    const folderObj = await FolderModel.findById(folderId)
      .select(folderFields)
      .populate(browseChildren())
      .lean();
    if (!belongsToCourse(folderObj, courseCode)) {
      return res.status(404).json({ message: "Folder not found" });
    }
    await filterPending([folderObj], req.user);
    computePopulatedFolderSubtreeCount(folderObj, courseCode, codes);

    return res.set("Cache-Control", "private, no-store").json(folderObj);
  } catch (err) {
    return res.status(500).json({ message: "Failed to read folder" });
  }
}

async function renameFolder(req, res) {
  return res.json(
    await changeFolderName(
      req.body.data,
      req.targetCourses,
      person(req.user, "BR"),
      req.targetPaths,
    ),
  );
}

export { createFolder, getFolderContent, renameFolder };
