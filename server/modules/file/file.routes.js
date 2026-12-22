import { deliver } from "./delivery.js";
import express from "express";
import { verifyFile, renameFile } from "./file.controller.js";
import isAuthenticated from "../../middleware/is-authenticated.js";
import { isBR, manageTarget } from "../../middleware/is-br.js";

const router = express.Router();
const manageFile = manageTarget((req) => req.params.id, { files: true });

router.put("/verify/:id", isAuthenticated, isBR, manageFile, verifyFile);
router.put("/rename/:id", isAuthenticated, isBR, manageFile, renameFile);

router.get("/:id/download", isAuthenticated, deliver("download"));
router.get("/:id/preview", isAuthenticated, deliver("preview"));
router.get("/:id/archive", isAuthenticated, deliver("archive"));

export default router;
