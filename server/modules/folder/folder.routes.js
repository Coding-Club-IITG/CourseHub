import express from "express";
import {
  createFolder,
  deleteFolder,
  getFolderContent,
  renameFolder,
} from "./folder.controller.js";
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
router.delete(
  "/delete",
  isAuthenticated,
  isBR,
  manageTarget((req) => req.body?.folder?._id),
  deleteFolder,
);
router.get("/content/:folderId", isAuthenticated, getFolderContent);
router.post(
  "/rename",
  isAuthenticated,
  isBR,
  manageTarget((req) => req.body?.data?.folderId),
  renameFolder,
);

export default router;
