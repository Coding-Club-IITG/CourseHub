import { filterPending } from "./visibility.js";
import { FileModel } from "../course/course.model.js";
import { renamedFile } from "../../utils/file-name.js";
import AppError from "../../utils/app-error.js";
import { isValidObjectId } from "mongoose";

export const verifyFile = async (req, res, next) => {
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
  } catch (error) {
    next(error);
  }
};

export const getAllFiles = async (req, res, next) => {
  try {
    const group = {
      childType: "File",
      children: await FileModel.find().sort({ uploadedAt: -1 }).lean(),
    };
    await filterPending([group], req.user);
    res.status(200).json(group.children);
  } catch (error) {
    next(error);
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
