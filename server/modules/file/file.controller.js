import { filterPending } from "./visibility.js";
import { FileModel } from "../course/course.model.js";
import { renamedFile } from "../../utils/file-name.js";
import AppError from "../../utils/app-error.js";
import logger from "../../utils/logger.js";
import { isValidObjectId } from "mongoose";

export const verifyFile = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id || !isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid file ID" });
    }

    const file = await FileModel.findById(id);
    if (!file) return res.status(404).json({ message: "File not found" });

    file.isVerified = true;
    await file.save();

    res.status(200).json({ message: "File verified successfully", file });
  } catch (err) {
    logger.error("File verification failed", {
      error: err,
      attributes: {
        dependency: "mongodb",
        operation: "verify-file",
        outcome: "failure",
        retryable: false,
      },
    });
    res.status(500).json({ message: "Server error", error: err.message });
  }
};

export const getAllFiles = async (req, res) => {
  try {
    const group = {
      childType: "File",
      children: await FileModel.find().sort({ uploadedAt: -1 }).lean(),
    };
    await filterPending([group], req.user);
    res.status(200).json(group.children);
  } catch (err) {
    logger.error("File query failed", {
      error: err,
      attributes: {
        dependency: "mongodb",
        operation: "query-files",
        outcome: "failure",
        retryable: false,
      },
    });
    res.status(500).json({ message: "Server error", error: err.message });
  }
};

export const renameFile = async (req, res, next) => {
  try {
    const file = await FileModel.findById(req.params.id)
      .select("name contributor")
      .lean();
    if (!file) throw new AppError(404, "File not found");
    const name = renamedFile(file, req.body?.newName);
    const result = await FileModel.updateOne(
      { _id: file._id, name: file.name },
      { $set: { name } },
    );
    if (!result.matchedCount)
      throw new AppError(409, "File changed. Refresh and retry.");
    res.json({
      message: "File renamed successfully",
      file: { _id: file._id, name },
    });
  } catch (error) {
    next(error);
  }
};
