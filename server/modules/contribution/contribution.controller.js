import { canSeeFile, reviewableFiles } from "../file/visibility.js";
import Contribution from "./contribution.model.js";
import AppError from "../../utils/app-error.js";
import UploadFile from "../../services/upload-file.js";
import fs from "fs";
import path from "path";
import { FolderModel, FileModel } from "../course/course.model.js";
import logger from "../../utils/logger.js";
import { normalizeCourseCode } from "../../utils/course.js";
import {
  getAccessToken,
  clearAccessTokenCache,
} from "../onedrive/onedrive.controller.js";
import axios from "axios";

async function GetAllContributions(req, res, next) {
  const allContributions = await Contribution.find({});
  res.json(allContributions);
}

async function HandleFileUpload(req, res) {
  const { draft, verified } = req.submission;
  const file = req.file;
  if (!file) throw new AppError(400, "File required");
  try {
    const { name, ext } = path.parse(file.originalname);
    const author = req.user.name.replace(/[\\/:*?"<>|~\x00-\x1f]/g, "_");
    const displayName = name + "~" + author + ext;
    const fileId = await UploadFile(file.path, displayName, verified);
    if (!fileId) throw new AppError(502, "File upload failed");
    const added = await Contribution.updateOne(
      { _id: draft._id, uploadedBy: String(req.user._id) },
      {
        $addToSet: { files: fileId },
        ...(!verified && { $set: { approved: false } }),
      },
    );
    if (!added.matchedCount) throw new AppError(409, "Contribution closed");
    const linked = await FolderModel.updateOne(
      { _id: draft.parentFolder, childType: "File" },
      { $addToSet: { children: fileId } },
    );
    if (!linked.matchedCount)
      throw new AppError(409, "Destination unavailable");
    return res.send(String(fileId));
  } finally {
    await fs.promises
      .unlink(file.path)
      .catch(() => logger.warn("Could not remove staged file"));
  }
}

async function GetMyContributions(req, res, next) {
  const myContributions = await Contribution.find({
    uploadedBy: req.user._id,
  }).populate({
    path: "files",
  });
  res.json(myContributions);
}

async function GetContributionsUpdatedSince(req, res, next) {
  const { date } = req.body;
  if (!date) return next(new AppError(400, "Invalid date"));
  const d = new Date(date);
  const contributions = await Contribution.find({ updatedAt: { $gte: d } });
  let codeSet = new Set();
  contributions.map((c) => codeSet.add(normalizeCourseCode(c.courseCode)));
  let codes = [];
  codeSet.forEach((c) => codes.push(c));
  return res.json({ codes, contributions });
}

async function GetBrContribution(req, res) {
  const pending = await FileModel.distinct("_id", {
    isVerified: { $ne: true },
  });
  const allowed = await reviewableFiles(pending, req.managedCourses);
  const unverifiedContributions = !allowed.size
    ? []
    : await Contribution.find({ files: { $in: [...allowed] } })
        .populate({
          path: "files",
          match: { _id: { $in: [...allowed] }, isVerified: { $ne: true } },
        })
        .lean();
  res.json({ unverifiedContributions });
}

async function viewFile(req, res, next) {
  try {
    const { id } = req.params;
    const file = await FileModel.findById(id);
    if (!file) {
      return res.status(404).json({ message: "File not found" });
    }
    if (!(await canSeeFile(req.user, file))) {
      return res.status(403).json({ message: "File is not verified" });
    }
    const getResponse = async () => {
      const accessToken = await getAccessToken();
      if (!accessToken) {
        return res.status(500).json({ message: "Access token not found" });
      }
      const response = await axios.get(
        `https://graph.microsoft.com/v1.0/me/drive/items/${file.fileId}/content`,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
          responseType: "stream",
        },
      );

      res.setHeader("Content-Type", response.headers["content-type"]);
      res.setHeader("Content-Length", response.headers["content-length"]);

      const downloadStream = response.data;
      res.on("close", () => {
        downloadStream.destroy();
      });
      downloadStream.pipe(res);
    };
    try {
      await getResponse();
    } catch (err) {
      if (err.response?.status === 401) {
        clearAccessTokenCache();
        return await getResponse();
      }
      throw err;
    }
  } catch (error) {
    next(error);
  }
}

export default {
  GetAllContributions,
  HandleFileUpload,
  GetMyContributions,
  GetContributionsUpdatedSince,
  GetBrContribution,
  viewFile,
};
