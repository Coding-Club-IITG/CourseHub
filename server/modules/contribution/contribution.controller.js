import { sendPage } from "../../utils/cursor.js";
import { personalHistory } from "./history.js";
import { reviewPage } from "./queue.js";
import UploadFile from "../../services/upload-file.js";
import { uploadName } from "../../utils/file-name.js";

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

async function GetMyContributions(req, res) {
  sendPage(res, await personalHistory(req.user, req.query.before));
}

async function GetBrContribution(req, res) {
  const { items: unverifiedContributions, next } = await reviewPage(req);
  res
    .set("Cache-Control", "private, no-store")
    .json({ unverifiedContributions, next });
}

export default {
  HandleFileUpload,
  GetMyContributions,
  GetBrContribution,
};
