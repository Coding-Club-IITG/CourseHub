import { archiveManifest } from "./archive.js";
import express from "express";
import {
  createFolder,
  getFolderContent,
  renameFolder,
} from "./folder.controller.js";
import { previewDeletion, deleteNode } from "./removal.js";
import isAuthenticated from "../../middleware/is-authenticated.js";
import { isBR, manageCourse, manageTarget } from "../../middleware/is-br.js";

const router = express.Router();

router.post(
  "/create",
  isAuthenticated,
  isBR,
  manageCourse,
  manageTarget((req) => req.body?.parentFolder, { withinCourse: true }),
  createFolder,
);
router
  .route("/node/:type/:id")
  .all(isAuthenticated, isBR)
  .get(previewDeletion)
  .delete(deleteNode);
router.get("/archive/:folderId", isAuthenticated, archiveManifest);
router.get("/content/:folderId", isAuthenticated, getFolderContent);
router.post(
  "/rename",
  isAuthenticated,
  isBR,
  manageTarget((req) => req.body?.data?.folderId),
  renameFolder,
);

export default router;
