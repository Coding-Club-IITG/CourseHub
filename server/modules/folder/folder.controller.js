import { filterPending } from "../file/visibility.js";
import { belongsToCourse, coursesForTarget } from "../course/membership.js";
import { FolderModel } from "../course/course.model.js";
import { deleteFile } from "../file/removal.js";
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

async function deleteFolder(req, res) {
  const { folder, parentFolderId, courseCode } = req.body;
  const folderId = folder._id;
  const normalizedCode = courseCode ? normalizeCourseCode(courseCode) : null;

  try {
    const folderDoc = await FolderModel.findById(folderId);

    // If the folder is shared with multiple courses and a specific course requested deletion
    if (
      folderDoc &&
      folderDoc.courses &&
      folderDoc.courses.length > 1 &&
      normalizedCode
    ) {
      // Option B: Safe Unlinking. Just remove this course's reference from the folder and its descendants
      await removeCourseFromFolderRecursive(folderId, normalizedCode);
      // We DO NOT pull it from parentFolderId.children, because other courses still need it.
      // It will be hidden from the UI via getFolderContent filtering.
    } else {
      // Standard Deletion: It's only used by one course, so safely delete the document entirely
      if (parentFolderId) {
        await FolderModel.findByIdAndUpdate(parentFolderId, {
          $pull: { children: folderId },
        });
      }
      await recursiveDelete(folder);
    }

    return res.json({ success: true, folderId });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

async function removeCourseFromFolderRecursive(folderId, codeToRemove) {
  const folder = await FolderModel.findById(folderId);
  if (!folder) return;

  await FolderModel.updateOne(
    { _id: folderId },
    { $pull: { courses: codeToRemove } },
  );

  if (folder.childType === "Folder") {
    for (const childId of folder.children) {
      await removeCourseFromFolderRecursive(childId, codeToRemove);
    }
  }
}

async function recursiveDelete(folder) {
  if (!folder.children) {
    await FolderModel.findByIdAndDelete(folder._id);
    return;
  }
  if (folder.childType === "Folder") {
    for (const subfolder of folder.children) {
      await recursiveDelete(subfolder);
    }
    await FolderModel.findByIdAndDelete(folder._id);
  } else if (folder.childType === "File") {
    for (const file of folder.children) {
      await deleteFile(file);
    }
    await FolderModel.findByIdAndDelete(folder._id);
  }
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

export { createFolder, deleteFolder, getFolderContent, renameFolder };
