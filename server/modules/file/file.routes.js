import { mountDelivery } from "./delivery.js";
import express from "express";
import {
  getAllFiles,
  verifyFile,
  getFileLink,
  renameFile,
} from "./file.controller.js";
import isAuthenticated from "../../middleware/is-authenticated.js";
import { isBR, manageTarget } from "../../middleware/is-br.js";
import { downloadFiles } from "../../scripts/download-file.js";

const router = express.Router();
const manageFile = manageTarget((req) => req.params.id, { files: true });

router.get("/all", isAuthenticated, getAllFiles);
router.put("/verify/:id", isAuthenticated, isBR, manageFile, verifyFile);
// route to download file
router.post("/download", downloadFiles);
router.get("/link/:id", isAuthenticated, getFileLink);
router.put("/rename/:id", isAuthenticated, isBR, manageFile, renameFile);

mountDelivery(router, "", isAuthenticated);

export default router;
