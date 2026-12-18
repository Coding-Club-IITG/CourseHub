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
  const { name, course, parentFolder, childType } = req.body;
  const newFolder = await FolderModel.create({
    name,
    courses: [normalizeCourseCode(course)],
    childType,
    children: [],
    totalFileCount: 0,
  });

  if (parentFolder) {
    const parent = await FolderModel.findById(parentFolder);
    parent.children.push(newFolder._id);
    await parent.save();
  }

  return res.json(newFolder);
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
    computePopulatedFolderSubtreeCount(folderObj, courseCode);

    return res.set("Cache-Control", "private, no-store").json(folderObj);
  } catch (err) {
    return res.status(500).json({ message: "Failed to read folder" });
  }
}

async function renameFolder(req, res) {
  const { folderId, newName } = req.body.data;
  try {
    const folder = await FolderModel.findByIdAndUpdate(
      folderId,
      { $set: { name: newName } },
      { new: true },
    );
    if (!folder) {
      return res.status(404).json({ message: "Folder not found" });
    }
    return res.json(folder);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

export { createFolder, getFolderContent, renameFolder };
