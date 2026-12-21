import { thumbnailFor } from "../services/thumbnail.js";
import { belongsToCourse } from "../modules/course/membership.js";
import { Types } from "mongoose";
import { FolderModel } from "../modules/course/course.model.js";
import { normalizeCourseCode } from "./course.js";
import logger from "./logger.js";

// Write totals from the leaves up
export async function calculateFolderSubtreeCount(folderId) {
  if (!folderId) return 0;

  try {
    const folder = await FolderModel.findById(folderId);
    if (!folder) return 0;

    let count = 0;

    if (folder.childType === "File") {
      count = Array.isArray(folder.children) ? folder.children.length : 0;
    } else if (folder.childType === "Folder") {
      if (Array.isArray(folder.children) && folder.children.length > 0) {
        for (const childId of folder.children) {
          const childCount = await calculateFolderSubtreeCount(childId);
          count += childCount;
        }
      }
    }

    await FolderModel.updateOne(
      { _id: folderId },
      { $set: { totalFileCount: count } },
    );
    return count;
  } catch (err) {
    logger.error("Folder subtree calculation failed", {
      error: err,
      attributes: {
        dependency: "mongodb",
        operation: "calculate-folder-subtree",
        outcome: "failure",
        retryable: false,
      },
    });
    return 0;
  }
}

// Load one level at a time and keep both file and folder fields
export const folderFields = "name courses childType children";
const childFields =
  folderFields + " contributor size fileId thumbnail.url isVerified";

export function browseChildren(depth = 5) {
  const level = {
    path: "children",
    select: childFields,
    strictPopulate: false,
  };
  if (depth > 1) level.populate = browseChildren(depth - 1);
  return level;
}

// Count only the folders linked to this course
export function computePopulatedFolderSubtreeCount(
  folderObj,
  courseCodeFilter = null,
  reachable,
) {
  if (!folderObj) return 0;

  // A linked code must also reach this folder through its ancestors
  if (reachable && folderObj.courses?.length > 1)
    folderObj.courses = folderObj.courses.filter((code) =>
      reachable.has(normalizeCourseCode(code)),
    );

  // Children at the depth limit are IDs
  if (folderObj.children?.some((child) => child instanceof Types.ObjectId)) {
    folderObj.children = [];
    folderObj.hasMore = true;
    return 0;
  }

  const normalizedCode = courseCodeFilter
    ? normalizeCourseCode(courseCodeFilter)
    : null;

  if (folderObj.childType === "File") {
    folderObj.children = (folderObj.children ?? []).map((file) => {
      const { _id, name, size, contributor, isVerified } = file;
      const url = thumbnailFor(file);
      return {
        _id,
        name,
        size,
        contributor,
        isVerified,
        thumbnail: url ? { url } : undefined,
      };
    });
    const count = Array.isArray(folderObj.children)
      ? folderObj.children.length
      : 0;
    folderObj.totalFileCount = count;
    return count;
  }

  if (folderObj.childType === "Folder") {
    let total = 0;
    if (Array.isArray(folderObj.children)) {
      if (normalizedCode) {
        folderObj.children = folderObj.children.filter((child) =>
          belongsToCourse(child, normalizedCode),
        );
      }

      const shared = new Set(folderObj.courses?.map(normalizeCourseCode));
      for (const child of folderObj.children) {
        if (child && typeof child === "object") {
          total += computePopulatedFolderSubtreeCount(
            child,
            courseCodeFilter,
            shared,
          );
        }
      }
    }
    folderObj.totalFileCount = total;
    return total;
  }

  folderObj.totalFileCount = folderObj.totalFileCount || 0;
  return folderObj.totalFileCount;
}
