import express from "express";
import {
  createFolder,
  deleteFolder,
  getFolderContent,
  renameFolder,
} from "./folder.controller.js";
import isAuthenticated from "../../middleware/is-authenticated.js";
import { isBR } from "../../middleware/is-br.js"; // if it's a named export

const router = express.Router();

router.post("/create", isAuthenticated, isBR, createFolder);
router.delete("/delete", isAuthenticated, isBR, deleteFolder);
router.get("/content/:folderId", isAuthenticated, getFolderContent);
router.post("/rename", isAuthenticated, isBR, renameFolder);

export default router;
