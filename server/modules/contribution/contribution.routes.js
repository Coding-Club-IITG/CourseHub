import { clearRejection, rejections } from "./feedback.js";
import {
  limited,
  drafts,
  transferBudget,
} from "../../middleware/request-limits.js";
import { createDraft, uploadContribution } from "./draft.js";
import isAdmin from "../../middleware/is-admin.js";
import { isBR } from "../../middleware/is-br.js";
import express from "express";
const router = express.Router();
import ContributionController from "./contribution.controller.js";
import catchAsync from "../../utils/catch-async.js";
import isAuthenticated from "../../middleware/is-authenticated.js";
import { stagedFile } from "../../middleware/staging.js";

const receive = stagedFile(50 * 1024 * 1024);
router.get("/rejections", isAuthenticated, catchAsync(rejections));
router.delete("/rejections/:id", isAuthenticated, catchAsync(clearRejection));
router.get("/", isAuthenticated, ContributionController.GetMyContributions);
router.get("/all", isAdmin, ContributionController.GetAllContributions);
router.post("/", isAuthenticated, limited(createDraft, drafts));
router.post(
  "/upload",
  isAuthenticated,
  limited(
    uploadContribution(receive, ContributionController.HandleFileUpload),
    transferBudget,
  ),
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
router.get("/view/:id", (_req, res) => res.sendStatus(410));
export default router;
