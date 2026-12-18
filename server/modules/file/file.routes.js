import { mountDelivery } from "./delivery.js";
import express from "express";
import { getAllFiles, verifyFile, renameFile } from "./file.controller.js";
import isAuthenticated from "../../middleware/is-authenticated.js";
import { isBR, manageTarget } from "../../middleware/is-br.js";

const router = express.Router();
const manageFile = manageTarget((req) => req.params.id, { files: true });

router.get("/all", isAuthenticated, getAllFiles);
router.put("/verify/:id", isAuthenticated, isBR, manageFile, verifyFile);
router.post("/download", (_req, res) => res.sendStatus(410));
router.get("/link/:id", (_req, res) => res.sendStatus(410));
router.put("/rename/:id", isAuthenticated, isBR, manageFile, renameFile);

mountDelivery(router, "", isAuthenticated);

export default router;
