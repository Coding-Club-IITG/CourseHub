import { reviewableFiles } from "../file/visibility.js";
import Contribution from "./contribution.model.js";
import AppError from "../../utils/app-error.js";
import UploadFile from "../../services/upload-file.js";
import { uploadName } from "../../utils/file-name.js";
import { FolderModel, FileModel } from "../course/course.model.js";
import { normalizeCourseCode } from "../../utils/course.js";

async function GetAllContributions(req, res, next) {
  const allContributions = await Contribution.find({});
  res.json(allContributions);
}

async function HandleFileUpload(req, res) {
  const { draft, verified } = req.submission;
  const file = req.file;

  const { name, extension } = uploadName(file.originalname);
  const contributor = req.user.name?.trim() || "Anonymous";
  const fileId = await UploadFile(file.path, {
    name,
    extension,
    contributor,
    verified,
  });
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
  if (!linked.matchedCount) throw new AppError(409, "Destination unavailable");
  return res.send(String(fileId));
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

export default {
  GetAllContributions,
  HandleFileUpload,
  GetMyContributions,
  GetContributionsUpdatedSince,
  GetBrContribution,
};
