import { reviewPage } from "./queue.js";
import Contribution from "./contribution.model.js";
import AppError from "../../utils/app-error.js";
import UploadFile from "../../services/upload-file.js";
import { uploadName } from "../../utils/file-name.js";

import { normalizeCourseCode } from "../../utils/course.js";

async function GetAllContributions(req, res, next) {
  const allContributions = await Contribution.find({});
  res.json(allContributions);
}

async function HandleFileUpload(req, res) {
  const { draft, verified } = req.submission;
  const file = req.file;

  const { name, extension } = uploadName(file.originalname);
  const fileId = await UploadFile(file.path, {
    draft,
    verified,
    name,
    extension,
    operation: req.body.operationId,
  });
  return res.send(String(fileId));
}

async function GetMyContributions(req, res, next) {
  const myContributions = await Contribution.find({
    uploadedBy: req.user._id,
  }).populate({
    path: "files",
    select: "name size contributor isVerified",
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
  const { items: unverifiedContributions, next } = await reviewPage(req);
  res
    .set("Cache-Control", "private, no-store")
    .json({ unverifiedContributions, next });
}

export default {
  GetAllContributions,
  HandleFileUpload,
  GetMyContributions,
  GetContributionsUpdatedSince,
  GetBrContribution,
};
