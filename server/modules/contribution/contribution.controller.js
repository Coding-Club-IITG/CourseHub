import { beforeId, pageOf, pageSize, sendPage } from "../../utils/cursor.js";
import { personalHistory } from "./history.js";
import { reviewPage } from "./queue.js";
import Contribution from "./contribution.model.js";
import AppError from "../../utils/app-error.js";
import UploadFile from "../../services/upload-file.js";
import { uploadName } from "../../utils/file-name.js";

import { normalizeCourseCode } from "../../utils/course.js";

async function GetAllContributions(req, res, next) {
  const rows = await Contribution.find(beforeId(req.query.before))
    .sort({ _id: -1 })
    .limit(pageSize + 1)
    .lean();
  sendPage(res, rows);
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
  sendPage(res, await personalHistory(req.user, req.query.before));
}

async function GetContributionsUpdatedSince(req, res, next) {
  const date = new Date(req.body?.date);
  if (!req.body?.date || !Number.isFinite(date.getTime()))
    return next(new AppError(400, "Invalid date"));
  const rows = await Contribution.find({
    updatedAt: { $gte: date },
    ...beforeId(req.query.before),
  })
    .sort({ _id: -1 })
    .limit(pageSize + 1)
    .lean();
  const { items: contributions, next: cursor } = pageOf(rows);
  const codes = [
    ...new Set(contributions.map((c) => normalizeCourseCode(c.courseCode))),
  ];
  return res.json({ codes, contributions, next: cursor });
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
