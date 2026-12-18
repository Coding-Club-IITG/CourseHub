import { limited, imageBatches } from "../../middleware/request-limits.js";
import express from "express";
import isAuthenticated from "../../middleware/is-authenticated.js";
import { pendingThumbnail, thumbnails } from "./onedrive.controller.js";

const router = express.Router();
router.post("/thumbnail", (_req, res) => res.sendStatus(410));
router.post("/thumbnails", isAuthenticated, limited(thumbnails, imageBatches));
router.get("/thumbnail/pending/:id", isAuthenticated, pendingThumbnail);
router.get(
  ["/:id", "/makeCourseById/:id", "/preview/:id", "/download/:id"],
  (_req, res) => res.sendStatus(410),
);

export default router;
