import { createDraft, authorizeUpload } from "./draft.js";
import isAdmin from "../../middleware/is-admin.js";
import { isBR } from "../../middleware/is-br.js";
import express from "express";
const router = express.Router();
import ContributionController from "./contribution.controller.js";
import catchAsync from "../../utils/catch-async.js";
import isAuthenticated from "../../middleware/is-authenticated.js";
import multer from "multer";

const upload = multer({
  dest: "external/uploads",
});
router.get("/", isAuthenticated, ContributionController.GetMyContributions);
router.get("/all", isAdmin, ContributionController.GetAllContributions);
router.post("/", isAuthenticated, catchAsync(createDraft));
router.post(
  "/upload",
  isAuthenticated,
  catchAsync(authorizeUpload),
  upload.single("file"),
  catchAsync(ContributionController.HandleFileUpload),
);
router.post(
  "/updated",
  isAdmin,
  catchAsync(ContributionController.GetContributionsUpdatedSince),
);
router.post(
  "/br",
  isAuthenticated,
  isBR,
  ContributionController.GetBrContribution,
);
router.get(
  "/view/:id",
  isAuthenticated,
  catchAsync(ContributionController.viewFile),
);
export default router;
